// Weak areas, progress, streaks and alerts. Pure code (no AI), so it is fast, free and predictable.
const store = require('../data/store');
const { round, todayISO, addDaysISO } = require('./utils');

const key = (t) => String(t || '').trim().toLowerCase();
const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const dayOf = (d) => new Date(d).toISOString().slice(0, 10);

function topicStats(attempts, doubts) {
  const topics = {}; // key -> { name, correct, total, doubts }
  const ensure = (name) => (topics[key(name)] ||= { name: String(name).trim(), correct: 0, total: 0, doubts: 0 });

  for (const a of attempts) {
    for (const [topic, r] of Object.entries(a.topic_results || {})) {
      const t = ensure(topic);
      t.correct += r.correct;
      t.total += r.total;
    }
  }
  for (const d of doubts) if (d.topic) ensure(d.topic).doubts += 1;
  return Object.values(topics);
}

// weakness = 70% (wrong answers in quizzes) + 30% (how many doubts asked on that topic)
function computeWeakAreas(attempts, doubts) {
  return topicStats(attempts, doubts)
    .map((t) => {
      const accuracy = t.total ? t.correct / t.total : null;
      const base = accuracy === null ? 0.5 : 1 - accuracy;
      const weakness = round(base * 0.7 + (Math.min(t.doubts, 5) / 5) * 0.3);
      return {
        topic: t.name,
        accuracy: accuracy === null ? null : Math.round(accuracy * 100),
        quiz_questions: t.total,
        doubts: t.doubts,
        weakness,
        level: weakness >= 0.5 ? 'weak' : weakness >= 0.3 ? 'average' : 'strong',
      };
    })
    .sort((a, b) => b.weakness - a.weakness);
}

function computeStreak(attempts, doubts) {
  const days = new Set([...attempts, ...doubts].map((x) => dayOf(x.created_at)));
  let cursor = todayISO();
  if (!days.has(cursor)) cursor = addDaysISO(cursor, -1); // grace: today may not be done yet
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}

function computeProgress(attempts, doubts) {
  const percents = attempts.map((a) => a.percent);
  const last3 = percents.slice(-3);
  const prev3 = percents.slice(-6, -3);
  const trend = prev3.length && last3.length ? Math.round(avg(last3) - avg(prev3)) : 0;
  return {
    quizzes_taken: attempts.length,
    average_percent: Math.round(avg(percents)),
    latest_percent: percents.length ? percents[percents.length - 1] : null,
    trend_points: trend, // + = improving, - = falling
    doubts_asked: doubts.length,
    doubts_resolved: doubts.filter((d) => d.status === 'resolved').length,
    streak_days: computeStreak(attempts, doubts),
  };
}

function computeAlerts(attempts, doubts, weakAreas) {
  const alerts = [];
  const percents = attempts.map((a) => a.percent);

  if (percents.length >= 4) {
    const recent = avg(percents.slice(-2));
    const before = avg(percents.slice(-4, -2));
    if (before - recent >= 15) {
      alerts.push({ type: 'falling_scores', message: `Quiz scores dropped from ${Math.round(before)}% to ${Math.round(recent)}%.` });
    }
  }

  const all = [...attempts, ...doubts].map((x) => dayOf(x.created_at)).sort();
  if (all.length) {
    const last = all[all.length - 1];
    const gap = Math.round((new Date(todayISO()) - new Date(last)) / 86400000);
    if (gap >= 3) alerts.push({ type: 'low_activity', message: `No study activity for ${gap} days.` });
  }

  const worst = weakAreas.find((w) => w.level === 'weak' && w.quiz_questions >= 3);
  if (worst) alerts.push({ type: 'weak_topic', message: `Struggling with ${worst.topic} (${worst.accuracy}% correct).` });

  return alerts;
}

// One call that gives everything the dashboards need
async function computeInsights(studentId) {
  const [attempts, doubts] = await Promise.all([store.listAttemptsByStudent(studentId), store.listDoubtsByStudent(studentId)]);
  const weak_areas = computeWeakAreas(attempts, doubts);
  return {
    progress: computeProgress(attempts, doubts),
    weak_areas,
    alerts: computeAlerts(attempts, doubts, weak_areas),
  };
}

module.exports = { computeInsights, computeWeakAreas, computeProgress, computeAlerts };
