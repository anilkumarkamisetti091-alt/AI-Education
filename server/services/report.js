// Weekly parent report. Person 3's cron job calls generateParentReport(studentId, parentLanguage)
// and makes it available in the parent portal and by email.
const store = require('../data/store');
const { askClaude } = require('./ai');
const { reportSystemPrompt, studentReportSystemPrompt } = require('./prompts');
const { computeInsights } = require('./analytics');
const { normLang } = require('./utils');

async function generateParentReport(studentId, language = 'en') {
  language = normLang(language);
  const student = await store.getUser(studentId);
  if (!student) throw new Error('Student not found');

  const insights = await computeInsights(studentId);
  const data = {
    student_name: student.name,
    progress: insights.progress,
    weak_topics: insights.weak_areas.filter((w) => w.level === 'weak').slice(0, 3).map((w) => w.topic),
    strong_topics: insights.weak_areas.filter((w) => w.level === 'strong').slice(0, 2).map((w) => w.topic),
    alerts: insights.alerts.map((a) => a.message),
  };

  try {
    return await askClaude({
      system: reportSystemPrompt(language),
      userContent: 'Student data (JSON):\n' + JSON.stringify(data, null, 2),
      maxTokens: 500,
      kind: 'report',
      mockData: { studentName: student.name, language },
    });
  } catch (err) {
    // If the AI is down, the parent still gets a basic English report
    const p = data.progress;
    return `Weekly update for ${student.name}: ${p.quizzes_taken} quizzes taken, average score ${p.average_percent}%, ${p.streak_days}-day study streak. ` +
      (data.weak_topics.length ? `Needs practice in: ${data.weak_topics.join(', ')}.` : 'Doing well overall.');
  }
}

async function generateStudentReport(studentId, language = 'en') {
  language = normLang(language);
  const student = await store.getUser(studentId);
  if (!student) throw new Error('Student not found');
  const insights = await computeInsights(studentId);
  const data = {
    name: student.name,
    progress: insights.progress,
    topics_to_practice: insights.weak_areas.filter((area) => area.level === 'weak').slice(0, 3).map((area) => area.topic),
    strong_topics: insights.weak_areas.filter((area) => area.level === 'strong').slice(0, 2).map((area) => area.topic),
  };
  return askClaude({
    system: studentReportSystemPrompt(language),
    userContent: 'Student progress data (JSON):\n' + JSON.stringify(data),
    maxTokens: 300,
    kind: 'report',
    mockData: { studentName: student.name, language },
  });
}

module.exports = { generateParentReport, generateStudentReport };
