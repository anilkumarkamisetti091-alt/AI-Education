// Starts the scheduled jobs. Times are in India time by default.
const cron = require('node-cron');
const { runWeeklyReports, runAlerts, runFeeReminders } = require('./automation');

function startCron() {
  const timezone = process.env.CRON_TZ || 'Asia/Kolkata';
  const jobs = [
    ['weekly parent reports', process.env.CRON_WEEKLY || '0 9 * * 0', runWeeklyReports],   // Sundays 9:00
    ['weekly fee reminders', process.env.CRON_FEE_REMINDERS || '0 10 * * 0', runFeeReminders],
    ['daily alerts', process.env.CRON_ALERTS || '0 18 * * *', runAlerts],                  // every day 18:00
  ];
  for (const [name, expr, fn] of jobs) {
    if (!cron.validate(expr)) { console.error(`[cron] invalid schedule "${expr}" for ${name}, skipped`); continue; }
    cron.schedule(expr, async () => {
      console.log(`[cron] running ${name}`);
      try { console.log('[cron] result', await fn()); } catch (e) { console.error('[cron] failed', e.message); }
    }, { timezone });
    console.log(`[cron] ${name}: "${expr}" (${timezone})`);
  }
}

module.exports = { startCron };
