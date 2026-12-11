// Development fixtures for integration tests. Reset with: npm run seed -- --reset
const bcrypt = require('bcryptjs');
const db = require('./db');
const store = require('./data/store');

const ago = (days, hour = 10) => {
  const d = new Date(); d.setUTCDate(d.getUTCDate() - days); d.setUTCHours(hour, 0, 0, 0); return d.toISOString();
};

function reset() {
  for (const t of ['automation_keys', 'outbox', 'reports', 'notifications', 'study_plans', 'quiz_attempts', 'quizzes', 'doubt_replies',
    'doubts', 'materials', 'enrollments', 'classes', 'parent_links', 'users']) db.prepare(`DELETE FROM ${t}`).run();
}

async function seed({ wipe = false } = {}) {
  if (wipe) reset();
  const password_hash = bcrypt.hashSync('demo1234', 10);
  const base = { password_hash };

  await store.createUser({ ...base, id: 'a1', name: 'Admin', email: 'admin@demo.com', role: 'admin', language: 'en', verified: true });
  await store.createUser({ ...base, id: 'p1', name: 'Dr. Lakshmi', email: 'professor@demo.com', role: 'professor', language: 'te',
    subjects: ['Mathematics', 'Physics'], languages: ['te', 'en'], verified: true, bio: 'Maths and Physics, 10 years of teaching' });
  await store.createUser({ ...base, id: 's1', name: 'Ravi', email: 'student@demo.com', role: 'student', language: 'te', grade: '10' });
  await store.createUser({ ...base, id: 's2', name: 'Priya', email: 'student2@demo.com', role: 'student', language: 'hi', grade: '10' });
  await store.createUser({ ...base, id: 'par1', name: 'Suresh', email: 'parent@demo.com', role: 'parent', language: 'te' });
  await store.createLink('par1', 's1', 'approved');

  // Class with materials
  const cls = await store.createClass({ professor_id: 'p1', title: 'Class 10 Mathematics', subject: 'Mathematics', join_code: 'MATH10' });
  await store.enroll(cls.id, 's1');
  await store.enroll(cls.id, 's2');
  await store.addMaterial({ class_id: cls.id, title: 'Quadratic Equations: notes', type: 'pdf', url: 'https://example.com/quadratic-notes.pdf', created_at: ago(5) });
  await store.addMaterial({ class_id: cls.id, title: 'Factorisation: video lesson', type: 'video', url: 'https://example.com/factorisation-video', created_at: ago(3) });

  // A quiz history so dashboards, weak areas and the parent report have data on day one
  await store.createQuiz({
    id: 'qseed', created_by: 'p1', title: 'Algebra basics', subject: 'Mathematics', topic: 'Algebra', difficulty: 'medium', language: 'en',
    questions: [
      { question: 'Solve x^2 - 5x + 6 = 0', options: ['x=2,3', 'x=1,6', 'x=-2,-3', 'x=0,5'], correct_index: 0, topic: 'Quadratic Equations', explanation: 'Factorise as (x-2)(x-3).' },
      { question: 'Factorise x^2 - 9', options: ['(x-3)(x+3)', '(x-9)(x+1)', '(x-3)^2', 'x(x-9)'], correct_index: 0, topic: 'Factorisation', explanation: 'Difference of squares.' },
      { question: 'sin 30 degrees equals', options: ['1/2', '1', 'sqrt(3)/2', '0'], correct_index: 0, topic: 'Trigonometry', explanation: 'Standard value.' },
    ],
  });
  const attempt = (student_id, percent, topic_results, daysAgo) =>
    store.saveAttempt({ quiz_id: 'qseed', student_id, score: Math.round(percent / 20), total: 5, percent, topic_results, created_at: ago(daysAgo) });
  await attempt('s1', 80, { Trigonometry: { correct: 2, total: 2 }, 'Quadratic Equations': { correct: 2, total: 3 } }, 6);
  await attempt('s1', 60, { Trigonometry: { correct: 2, total: 2 }, 'Quadratic Equations': { correct: 1, total: 3 } }, 4);
  await attempt('s1', 40, { Factorisation: { correct: 0, total: 3 }, 'Quadratic Equations': { correct: 2, total: 2 } }, 2);
  await attempt('s1', 20, { Factorisation: { correct: 0, total: 3 }, 'Quadratic Equations': { correct: 1, total: 2 } }, 1);
  await attempt('s2', 90, { Trigonometry: { correct: 2, total: 2 }, 'Quadratic Equations': { correct: 3, total: 3 } }, 3);
  await attempt('s2', 85, { Factorisation: { correct: 3, total: 3 }, 'Quadratic Equations': { correct: 1, total: 2 } }, 1);

  // One resolved doubt so the history is not empty
  const d = await store.createDoubt({
    student_id: 's1', question: 'How do I factorise x^2 - 9?', language: 'te', subject: 'Mathematics', topic: 'Factorisation',
    ai_answer: '**Step 1:** Notice x^2 - 9 = x^2 - 3^2.\n\n**Step 2:** Use a^2 - b^2 = (a-b)(a+b).\n\n**Answer:** (x-3)(x+3)',
    follow_up_tip: 'Try factorising x^2 - 16.', confidence: 0.55, status: 'resolved', escalated_reason: 'low_confidence', professor_id: 'p1', created_at: ago(2, 12),
  });
  await store.addReply({ doubt_id: d.id, sender_id: 'p1', message: 'Remember: difference of two squares. Practise 5 more like this.' });
}

module.exports = { seed };

if (require.main === module) {
  require('dotenv').config({ quiet: true });
  seed({ wipe: process.argv.includes('--reset') })
    .then(() => { console.log('Development fixtures created.'); process.exit(0); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
