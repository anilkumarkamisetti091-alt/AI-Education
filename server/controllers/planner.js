// AI study planner: exam dates + daily hours (+ the student's weak topics) -> 7-day schedule
const store = require('../data/store');
const { askClaudeJSON } = require('../services/ai');
const { plannerSystemPrompt } = require('../services/prompts');
const { computeInsights } = require('../services/analytics');
const { httpError, normLang, clamp, todayISO, addDaysISO } = require('../services/utils');

const SESSION_TYPES = ['learn', 'practice', 'revise', 'mock_test'];
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s));

// Makes sure the AI plan is safe to show: valid dates, valid types, never above the daily limit
function normalizePlan(plan, dailyHours, today) {
  const limit = Math.round(dailyHours * 60);
  const rawDays = Array.isArray(plan?.days) ? plan.days : [];
  if (!rawDays.length) throw httpError(502, 'AI could not create a valid plan. Please try again.');

  const days = rawDays.slice(0, 7).map((d, i) => {
    let sessions = (Array.isArray(d.sessions) ? d.sessions : [])
      .filter((s) => s && s.subject && s.topic && Number(s.minutes) > 0)
      .map((s) => ({
        subject: String(s.subject),
        topic: String(s.topic),
        minutes: Math.round(Number(s.minutes)),
        type: SESSION_TYPES.includes(s.type) ? s.type : 'learn',
      }));
    const total = sessions.reduce((a, s) => a + s.minutes, 0);
    if (total > limit * 1.05) {
      const f = limit / total; // scale down, rounded to 5 minutes
      sessions = sessions.map((s) => ({ ...s, minutes: Math.max(10, Math.round((s.minutes * f) / 5) * 5) }));
    }
    return { date: isDate(d.date) ? d.date : addDaysISO(today, i), sessions };
  });

  return {
    summary: String(plan.summary || ''),
    days,
    milestones: (Array.isArray(plan.milestones) ? plan.milestones : []).map((m) => ({
      subject: String(m.subject || ''), by_date: String(m.by_date || ''), goal: String(m.goal || ''),
    })),
    tips: (Array.isArray(plan.tips) ? plan.tips : []).map(String).slice(0, 5),
  };
}

// POST /planner/generate
// body: { subjects: [{ name, examDate: "YYYY-MM-DD" }], dailyHours: 2, language? }
exports.generatePlan = async (req, res) => {
  const today = todayISO();
  const dailyHours = clamp(Number(req.body.dailyHours) || 0, 0.5, 12);
  if (!req.body.dailyHours) throw httpError(400, 'dailyHours is required (0.5 to 12)');

  const subjects = (Array.isArray(req.body.subjects) ? req.body.subjects : []).slice(0, 6).map((s) => ({
    name: String(s?.name || '').trim(),
    examDate: String(s?.examDate || ''),
  }));
  if (!subjects.length) throw httpError(400, 'Add at least one subject');
  for (const s of subjects) {
    if (!s.name) throw httpError(400, 'Every subject needs a name');
    if (!isDate(s.examDate)) throw httpError(400, `Exam date for ${s.name} must be YYYY-MM-DD`);
    if (s.examDate < today) throw httpError(400, `Exam date for ${s.name} is in the past`);
    s.daysLeft = Math.round((new Date(s.examDate) - new Date(today)) / 86400000);
  }

  const language = normLang(req.body.language || req.user.language);
  const { weak_areas } = await computeInsights(req.user.id);
  const weak = weak_areas.filter((w) => w.level === 'weak').slice(0, 5).map((w) => w.topic);

  const raw = await askClaudeJSON({
    kind: 'plan',
    system: plannerSystemPrompt({ language, today, dailyHours }),
    userContent: JSON.stringify({ subjects, daily_hours: dailyHours, weak_topics: weak }, null, 2),
    maxTokens: 3500,
    mockData: { today, dailyHours, subjects },
  });

  const plan = normalizePlan(raw, dailyHours, today);
  const saved = await store.saveStudyPlan({ student_id: req.user.id, subjects, daily_hours: dailyHours, language, plan });
  res.status(201).json({ plan: saved.plan, weak_topics_used: weak, id: saved.id });
};

// GET /planner/me   -> latest saved plan
exports.myPlan = async (req, res) => {
  const saved = await store.getStudyPlan(req.user.id);
  if (!saved) throw httpError(404, 'No study plan yet');
  res.json({ plan: saved.plan, created_at: saved.created_at });
};
