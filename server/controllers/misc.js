// Notifications (mark read), student progress, profile
const store = require('../data/store');
const { computeInsights } = require('../services/analytics');
const { httpError, normLang } = require('../services/utils');

// POST /notifications/read  -> marks all as read
exports.markRead = async (req, res) => {
  await store.markNotificationsRead(req.user.id);
  res.json({ ok: true });
};

// GET /students/:id/progress   -> allowed: the student, an APPROVED parent, a professor who teaches them, an admin
exports.studentProgress = async (req, res) => {
  const sid = req.params.id;
  const u = req.user;
  const student = await store.getUser(sid);
  if (!student || student.role !== 'student') throw httpError(404, 'Student not found');
  const allowed =
    u.id === sid ||
    (u.role === 'admin' && (!u.college_id || u.college_id === student.college_id)) ||
    (u.role === 'parent' && (await store.isApprovedLink(u.id, sid))) ||
    (u.role === 'professor' && (await store.professorHasStudent(u.id, sid)));
  if (!allowed) throw httpError(403, 'You are not allowed to see this student');
  res.json({ student: { id: student.id, name: student.name }, ...(await computeInsights(sid)) });
};

// PUT /profile   { name?, language?, bio?, subjects? [professor], languages? [professor] }
exports.updateProfile = async (req, res) => {
  const b = req.body;
  const patch = {};
  if (b.name !== undefined) { patch.name = String(b.name).trim().slice(0, 100); if (!patch.name) throw httpError(400, 'Name cannot be empty'); }
  if (b.language !== undefined) patch.language = normLang(b.language);
  if (b.bio !== undefined) patch.bio = String(b.bio).trim().slice(0, 500) || null;
  if (req.user.role === 'professor') {
    const list = (v) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 10) : undefined);
    if (list(b.subjects)) patch.subjects = list(b.subjects);       // doubts are routed using these
    if (list(b.languages)) patch.languages = list(b.languages);
  }
  res.json({ user: await store.updateUser(req.user.id, patch) });
};
