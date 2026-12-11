// DEV STORE (in memory). Person 3 replaces the inside of these functions with PostgreSQL/SQLite queries.
// Keep the same function names and return shapes, and nothing in controllers/services needs to change.
// All functions are async so swapping to a real database is painless.

const daysAgo = (n, hour = 10) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

let seq = 100;
const nextId = (p) => `${p}${++seq}`;

const db = {
  users: [
    { id: 's1', name: 'Ravi', role: 'student', language: 'te', grade: '10' },
    { id: 'p1', name: 'Dr. Lakshmi', role: 'professor', language: 'te', subjects: ['Mathematics', 'Physics'], languages: ['te', 'en'], verified: true },
    { id: 'par1', name: 'Suresh (Ravi\'s father)', role: 'parent', language: 'te', children: ['s1'] },
  ],
  doubts: [],
  doubtReplies: [],
  quizzes: [],
  // Demo history so the dashboard and parent report have data on day one
  attempts: [
    { id: 'a1', quiz_id: 'seed', student_id: 's1', score: 4, total: 5, percent: 80, topic_results: { Trigonometry: { correct: 2, total: 2 }, 'Quadratic Equations': { correct: 2, total: 3 } }, created_at: daysAgo(6) },
    { id: 'a2', quiz_id: 'seed', student_id: 's1', score: 3, total: 5, percent: 60, topic_results: { Trigonometry: { correct: 2, total: 2 }, 'Quadratic Equations': { correct: 1, total: 3 } }, created_at: daysAgo(4) },
    { id: 'a3', quiz_id: 'seed', student_id: 's1', score: 2, total: 5, percent: 40, topic_results: { Factorisation: { correct: 0, total: 3 }, 'Quadratic Equations': { correct: 2, total: 2 } }, created_at: daysAgo(2) },
    { id: 'a4', quiz_id: 'seed', student_id: 's1', score: 1, total: 5, percent: 20, topic_results: { Factorisation: { correct: 0, total: 3 }, 'Quadratic Equations': { correct: 1, total: 2 } }, created_at: daysAgo(1) },
  ],
  studyPlans: [],
  notifications: [],
};

const byDate = (a, b) => new Date(a.created_at) - new Date(b.created_at);

module.exports = {
  // ---------- users ----------
  async getUser(id) { return db.users.find((u) => u.id === id) || null; },
  async listProfessors() { return db.users.filter((u) => u.role === 'professor'); },

  // ---------- doubts ----------
  async createDoubt(d) {
    const doubt = { id: nextId('d'), created_at: new Date().toISOString(), ...d };
    db.doubts.push(doubt);
    return doubt;
  },
  async getDoubt(id) { return db.doubts.find((d) => d.id === id) || null; },
  async updateDoubt(id, patch) {
    const d = db.doubts.find((x) => x.id === id);
    if (d) Object.assign(d, patch);
    return d || null;
  },
  async listDoubtsByStudent(studentId) { return db.doubts.filter((d) => d.student_id === studentId).sort(byDate); },
  // professor inbox: assigned to me, or not assigned to anyone yet
  async listDoubtInbox(professorId, status = 'escalated') {
    return db.doubts.filter((d) => d.status === status && (d.professor_id === professorId || !d.professor_id)).sort(byDate);
  },
  async countOpenForProfessor(professorId) {
    return db.doubts.filter((d) => d.professor_id === professorId && d.status === 'escalated').length;
  },
  async addReply(r) {
    const reply = { id: nextId('r'), created_at: new Date().toISOString(), ...r };
    db.doubtReplies.push(reply);
    return reply;
  },
  async listReplies(doubtId) { return db.doubtReplies.filter((r) => r.doubt_id === doubtId).sort(byDate); },

  // ---------- quizzes ----------
  async createQuiz(q) {
    const quiz = { id: nextId('q'), created_at: new Date().toISOString(), ...q };
    db.quizzes.push(quiz);
    return quiz;
  },
  async getQuiz(id) { return db.quizzes.find((q) => q.id === id) || null; },
  async saveAttempt(a) {
    const attempt = { id: nextId('a'), created_at: new Date().toISOString(), ...a };
    db.attempts.push(attempt);
    return attempt;
  },
  async listAttemptsByStudent(studentId) { return db.attempts.filter((a) => a.student_id === studentId).sort(byDate); },

  // ---------- study plans ----------
  async saveStudyPlan(p) {
    db.studyPlans = db.studyPlans.filter((x) => x.student_id !== p.student_id); // keep latest only
    const plan = { id: nextId('sp'), created_at: new Date().toISOString(), ...p };
    db.studyPlans.push(plan);
    return plan;
  },
  async getStudyPlan(studentId) { return db.studyPlans.find((p) => p.student_id === studentId) || null; },

  // ---------- notifications ----------
  async addNotification(n) {
    const note = { id: nextId('n'), read: false, created_at: new Date().toISOString(), ...n };
    db.notifications.push(note);
    return note;
  },
  async listNotifications(userId) { return db.notifications.filter((n) => n.user_id === userId).sort(byDate).reverse(); },
};
