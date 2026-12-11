// Classes, join codes, enrollment, study materials, class analytics
const store = require('../data/store');
const { computeInsights } = require('../services/analytics');
const { httpError } = require('../services/utils');

const MATERIAL_TYPES = ['note', 'video', 'pdf'];
const ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'excused'];

async function ownedClass(req, classId = req.params.id) {
  const cls = await store.getClass(classId);
  if (!cls) throw httpError(404, 'Class not found');
  if (cls.professor_id !== req.user.id) throw httpError(403, 'This is not your class');
  return cls;
}

async function accessibleClass(class_id, user) {
  const cls = await store.getClass(class_id);
  if (!cls) throw httpError(404, 'Class not found');
  const professor = await store.getUser(cls.professor_id);
  if (!user.college_id || !professor || professor.college_id !== user.college_id) throw httpError(404, 'Class not found');
  const isOwner = user.role === 'professor' && cls.professor_id === user.id;
  const isStudent = user.role === 'student' && await store.isEnrolled(cls.id, user.id);
  if (!isOwner && !isStudent) throw httpError(403, 'Not allowed');
  return cls;
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

// POST /classes   { title, subject }   (verified professor)
exports.create = async (req, res) => {
  if (!req.user.verified) throw httpError(403, 'Your professor account is waiting for admin verification');
  if (!req.user.college_id) throw httpError(403, 'Your account must be associated with an approved college');
  const title = String(req.body.title || '').trim().slice(0, 120);
  const subject = String(req.body.subject || '').trim().slice(0, 60);
  if (!title || !subject) throw httpError(400, 'Title and subject are required');
  res.status(201).json({ class: await store.createClass({ professor_id: req.user.id, title, subject }) });
};

// GET /classes  -> professor: own classes | student: joined classes
exports.list = async (req, res) => {
  const classes = req.user.role === 'professor'
    ? await store.listClassesByProfessor(req.user.id)
    : await store.listClassesByStudent(req.user.id);
  res.json({ classes });
};

// POST /classes/join   { code }   (student)
exports.join = async (req, res) => {
  const cls = await store.getClassByCode(String(req.body.code || '').trim());
  if (!cls) throw httpError(404, 'No class found with that code');
  const professor = await store.getUser(cls.professor_id);
  if (!req.user.college_id || !professor || professor.college_id !== req.user.college_id) {
    throw httpError(404, 'No class found with that code');
  }
  const joined = await store.enroll(cls.id, req.user.id);
  if (joined) {
    await store.addNotification({ user_id: cls.professor_id, type: 'new_student', message: `${req.user.name} joined ${cls.title}`, ref_id: cls.id });
  }
  res.status(joined ? 201 : 200).json({ class: cls, already_joined: !joined });
};

// GET /classes/:id  -> class + materials (+ students for the professor)
exports.get = async (req, res) => {
  const cls = await accessibleClass(req.params.id, req.user);
  const isOwner = req.user.role === 'professor' && cls.professor_id === req.user.id;
  const isStudent = req.user.role === 'student' && (await store.isEnrolled(cls.id, req.user.id));
  if (!isOwner && !isStudent) throw httpError(403, 'Not allowed');
  res.json({
    class: cls,
    materials: await store.listMaterials(cls.id),
    ...(isOwner ? { students: await store.listClassStudents(cls.id) } : {}),
  });
};

// POST /classes/:id/materials   { title, type: note|video|pdf, url }   (class owner)
exports.addMaterial = async (req, res) => {
  const cls = await ownedClass(req);
  const title = String(req.body.title || '').trim().slice(0, 150);
  const type = req.body.type;
  const url = String(req.body.url || '').trim();
  if (!title) throw httpError(400, 'Title is required');
  if (!MATERIAL_TYPES.includes(type)) throw httpError(400, 'Type must be note, video or pdf');
  if (!/^https?:\/\/\S+$/i.test(url)) throw httpError(400, 'URL must start with http:// or https://');

  const material = await store.addMaterial({ class_id: cls.id, title, type, url });
  for (const s of await store.listClassStudents(cls.id)) {
    await store.addNotification({ user_id: s.id, type: 'new_material', message: `New ${type} in ${cls.title}: ${title}`, ref_id: cls.id });
  }
  res.status(201).json({ material });
};

// GET /classes/:id/analytics   (class owner) -> each student's average, weakest topic and who is struggling
exports.analytics = async (req, res) => {
  const cls = await ownedClass(req);
  const students = [];
  for (const s of await store.listClassStudents(cls.id)) {
    const { progress, weak_areas, alerts } = await computeInsights(s.id);
    const weak = weak_areas.find((w) => w.level === 'weak');
    students.push({
      id: s.id, name: s.name, average_percent: progress.average_percent, quizzes_taken: progress.quizzes_taken,
      doubts_asked: progress.doubts_asked, streak_days: progress.streak_days, weakest_topic: weak ? weak.topic : null,
      struggling: progress.quizzes_taken > 0 && (progress.average_percent < 50 || alerts.some((a) => a.type === 'falling_scores')),
    });
  }
  const withQuizzes = students.filter((s) => s.quizzes_taken > 0);
  res.json({
    class: cls,
    class_average: withQuizzes.length ? Math.round(withQuizzes.reduce((a, s) => a + s.average_percent, 0) / withQuizzes.length) : null,
    students,
  });
};

exports.listRules = async (req, res) => {
  const cls = await accessibleClass(req.params.id, req.user);
  res.json({ rules: await store.listClassRules(cls.id, req.user.role === 'student' ? req.user.id : null) });
};

exports.addRule = async (req, res) => {
  const cls = await ownedClass(req);
  const title = String(req.body.title || '').trim();
  const details = String(req.body.details || '').trim();
  if (!title || title.length > 120 || !details || details.length > 2000) {
    throw httpError(400, 'Rule title (1-120 characters) and details (1-2000 characters) are required');
  }
  const rule = await store.addClassRule({ class_id: cls.id, title, details });
  for (const student of await store.listClassStudents(cls.id)) {
    await store.addNotification({ user_id: student.id, type: 'class_rule', message: `New class rule in ${cls.title}: ${title}`, ref_id: cls.id });
  }
  res.status(201).json({ rule });
};

exports.acknowledgeRule = async (req, res) => {
  const rule = await store.getClassRule(req.params.ruleId);
  if (!rule) throw httpError(404, 'Rule not found');
  if (!(await store.isEnrolled(rule.class_id, req.user.id))) throw httpError(403, 'You are not enrolled in this class');
  await store.acknowledgeClassRule(rule.id, req.user.id);
  res.json({ acknowledged: true });
};

exports.listAssignments = async (req, res) => {
  const cls = await accessibleClass(req.params.id, req.user);
  res.json({ assignments: await store.listAssignments(cls.id, req.user.role === 'student' ? req.user.id : null) });
};

exports.createAssignment = async (req, res) => {
  const cls = await ownedClass(req);
  const title = String(req.body.title || '').trim();
  const instructions = String(req.body.instructions || '').trim();
  const dueAt = String(req.body.due_at || '');
  if (!title || title.length > 150 || !instructions || instructions.length > 5000) {
    throw httpError(400, 'Assignment title (1-150 characters) and instructions (1-5000 characters) are required');
  }
  const dueTime = Date.parse(dueAt);
  if (!Number.isFinite(dueTime) || !/^\d{4}-\d{2}-\d{2}T/.test(dueAt)) throw httpError(400, 'Enter a valid assignment due date and time');
  const assignment = await store.createAssignment({ class_id: cls.id, title, instructions, due_at: new Date(dueTime).toISOString() });
  for (const student of await store.listClassStudents(cls.id)) {
    await store.addNotification({ user_id: student.id, type: 'assignment', message: `New assignment in ${cls.title}: ${title}`, ref_id: assignment.id });
  }
  res.status(201).json({ assignment });
};

exports.submitAssignment = async (req, res) => {
  const assignment = await store.getAssignment(req.params.assignmentId);
  if (!assignment) throw httpError(404, 'Assignment not found');
  if (!(await store.isEnrolled(assignment.class_id, req.user.id))) throw httpError(403, 'You are not enrolled in this class');
  const response = String(req.body.response || '').trim();
  if (!response || response.length > 10000) throw httpError(400, 'Submission must be 1-10000 characters');
  const submission = await store.saveAssignmentSubmission({ assignment_id: assignment.id, student_id: req.user.id, response });
  const cls = await store.getClass(assignment.class_id);
  await store.addNotification({ user_id: cls.professor_id, type: 'submission', message: `${req.user.name} submitted ${assignment.title}`, ref_id: assignment.id });
  res.status(201).json({ submission, late: Date.now() > new Date(assignment.due_at).getTime() });
};

exports.assignmentSubmissions = async (req, res) => {
  const assignment = await store.getAssignment(req.params.assignmentId);
  if (!assignment) throw httpError(404, 'Assignment not found');
  const cls = await ownedClass(req, assignment.class_id);
  res.json({ submissions: await store.listAssignmentSubmissions(assignment.id), students: await store.listClassStudents(cls.id) });
};

exports.gradeSubmission = async (req, res) => {
  const assignment = await store.getAssignment(req.params.assignmentId);
  if (!assignment) throw httpError(404, 'Assignment not found');
  await ownedClass(req, assignment.class_id);
  const grade = Number(req.body.grade);
  const feedback = String(req.body.feedback || '').trim();
  if (!Number.isInteger(grade) || grade < 0 || grade > 100 || feedback.length > 2000) {
    throw httpError(400, 'Grade must be an integer from 0 to 100 and feedback must be under 2000 characters');
  }
  const submission = await store.gradeAssignment(assignment.id, req.params.studentId, grade, feedback);
  if (!submission) throw httpError(404, 'Submission not found');
  await store.addNotification({ user_id: req.params.studentId, type: 'grade', message: `Your assignment "${assignment.title}" was graded`, ref_id: assignment.id });
  res.json({ submission });
};

exports.classAttendance = async (req, res) => {
  const cls = await accessibleClass(req.params.id, req.user);
  const date = req.query.date || null;
  if (date && !validDate(date)) throw httpError(400, 'Date must be YYYY-MM-DD');
  const records = await store.listAttendance(cls.id, date, req.user.role === 'student' ? req.user.id : null);
  res.json({ attendance: records, ...(req.user.role === 'professor' ? { students: await store.listClassStudents(cls.id) } : {}) });
};

exports.recordAttendance = async (req, res) => {
  const cls = await ownedClass(req);
  const studentId = req.params.studentId;
  const date = String(req.body.date || '');
  const status = req.body.status;
  if (!validDate(date)) throw httpError(400, 'Date must be a valid YYYY-MM-DD date');
  if (!ATTENDANCE_STATUSES.includes(status)) throw httpError(400, 'Status must be present, absent, late or excused');
  if (!(await store.isEnrolled(cls.id, studentId))) throw httpError(404, 'Student is not enrolled in this class');
  const record = await store.recordAttendance({ class_id: cls.id, student_id: studentId, attendance_date: date, status, recorded_by: req.user.id });
  await store.addNotification({ user_id: studentId, type: 'attendance', message: `Attendance marked ${status} for ${cls.title} on ${date}`, ref_id: cls.id });
  res.json({ attendance: record });
};
