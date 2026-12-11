// THE AUTOMATION: weekly AI reports and daily alerts for parents. Runs by itself (cron) or on demand.
const store = require('../data/store');
const { generateParentReport } = require('./report');
const { computeInsights } = require('./analytics');
const { sendEmail } = require('./notify');

// "2026-W49": used so each report/alert is sent only once per week
function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

// For every approved parent-child link: AI writes the report in the parent's language, then it is emailed and stored in-app.
async function runWeeklyReports({ force = false } = {}) {
  const summary = { sent: 0, skipped: 0, failed: 0, reports: [] };
  const links = await store.listApprovedLinksAll();
  for (const { parent_id, student_id } of links) {
    try {
      const [parent, student] = await Promise.all([store.getUser(parent_id), store.getUser(student_id)]);
      if (!parent || !student) continue;
      if (!force && !(await store.claimAutomationKey(`weekly:${parent_id}:${student_id}:${weekKey()}`))) { summary.skipped++; continue; }

      const text = await generateParentReport(student_id, parent.language);
      await store.saveReport({ student_id, language: parent.language, text });
      await sendEmail(parent, { subject: `Weekly progress report: ${student.name}`, text });
      await store.addNotification({ user_id: parent_id, type: 'weekly_report', message: `Weekly report for ${student.name} is ready`, ref_id: student_id });
      summary.sent++;
      summary.reports.push({ parent: parent.name, student: student.name, language: parent.language });
    } catch (err) {
      console.error('[weekly-report] failed for', parent_id, student_id, err.message);
      summary.failed++;
    }
  }

  return summary;
}

// Looks for falling scores, low activity and weak topics, and tells the parent (each alert type once per week).
async function runAlerts({ force = false } = {}) {
  const summary = { alerts_sent: 0, skipped: 0, failed: 0 };
  const links = await store.listApprovedLinksAll();
  for (const { parent_id, student_id } of links) {
    try {
      const [parent, student] = await Promise.all([store.getUser(parent_id), store.getUser(student_id)]);
      if (!parent || !student) continue;
      const { alerts } = await computeInsights(student_id);
      for (const a of alerts) {
        if (!force && !(await store.claimAutomationKey(`alert:${parent_id}:${student_id}:${a.type}:${weekKey()}`))) { summary.skipped++; continue; }
        const text = `${student.name}: ${a.message}`;
        await store.addNotification({ user_id: parent_id, type: 'alert', message: text, ref_id: student_id });
        await sendEmail(parent, { subject: `Alert for ${student.name}`, text });
        summary.alerts_sent++;
      }
    } catch (err) {
      console.error('[alerts] failed for', parent_id, student_id, err.message);
      summary.failed++;
    }
  }
  return summary;
}

async function runFeeReminders({ force = false } = {}) {
  const summary = { reminders: 0, skipped: 0, failed: 0 };
  const reminderLimit = new Date();
  reminderLimit.setUTCDate(reminderLimit.getUTCDate() + 7);
  const dueFees = await store.listDueFeeRecords(reminderLimit.toISOString().slice(0, 10));

  for (const fee of dueFees) {
    try {
      const student = await store.getUser(fee.student_id);
      if (!student) continue;
      const week = weekKey();
      const inAppKey = `fee-reminder:student:${fee.id}:${week}`;
      if (force || await store.claimAutomationKey(inAppKey)) {
        await store.addNotification({ user_id: student.id, type: 'fee_reminder', message: `Fee due soon or overdue: ${fee.description}, ${fee.due_date}.`, ref_id: fee.id });
        summary.reminders++;
      }
      const parentsWithFeeSharing = await store.listApprovedParentsForPreference(student.id, 'fees_enabled');
      for (const parent of parentsWithFeeSharing) {
        const parentKey = `fee-reminder:parent:${fee.id}:${parent.id}:${week}`;
        if (force || await store.claimAutomationKey(parentKey)) {
          await store.addNotification({ user_id: parent.id, type: 'fee_reminder', message: `A fee for ${student.name} is due soon or overdue.`, ref_id: fee.id });
        }
      }

    } catch (err) {
      console.error('[fee-reminder] failed for fee', fee.id, err.message);
      summary.failed++;
    }
  }
  return summary;
}

module.exports = { runWeeklyReports, runAlerts, runFeeReminders, weekKey };
