const store = require('../data/store');
const { httpError } = require('../services/utils');

exports.list = async (req, res) => {
  res.json({ cohorts: await store.listCohorts(), students: await store.listStudentsForAdmin() });
};

exports.create = async (req, res) => {
  const name = String(req.body.name || '').trim();
  const department = String(req.body.department || '').trim();
  const academic_year = String(req.body.academic_year || '').trim();
  if (!name || name.length > 100 || !department || department.length > 100 || !academic_year || academic_year.length > 30) {
    throw httpError(400, 'Enter a cohort name (1-100), department (1-100), and academic year (1-30 characters)');
  }
  if (await store.getCohortByName(name)) throw httpError(409, 'A cohort with this name already exists');
  res.status(201).json({ cohort: await store.createCohort({ name, department, academic_year, created_by: req.user.id }) });
};

exports.members = async (req, res) => {
  const cohort = await store.getCohort(req.params.id);
  if (!cohort) throw httpError(404, 'Cohort not found');
  res.json({ cohort, students: await store.listCohortStudents(cohort.id) });
};

exports.addStudent = async (req, res) => {
  const cohort = await store.getCohort(req.params.id);
  if (!cohort) throw httpError(404, 'Cohort not found');
  const student = await store.getUser(req.params.studentId);
  if (!student || student.role !== 'student') throw httpError(404, 'Student not found');
  const added = await store.addStudentToCohort(cohort.id, student.id, req.user.id);
  if (added) {
    await store.addNotification({ user_id: student.id, type: 'cohort', message: `You were added to ${cohort.name}.`, ref_id: cohort.id });
  }
  res.status(added ? 201 : 200).json({ added });
};

exports.removeStudent = async (req, res) => {
  const removed = await store.removeStudentFromCohort(req.params.id, req.params.studentId);
  if (!removed) throw httpError(404, 'Cohort membership not found');
  res.json({ removed: true });
};

exports.announce = async (req, res) => {
  const cohort = await store.getCohort(req.params.id);
  if (!cohort) throw httpError(404, 'Cohort not found');
  const title = String(req.body.title || '').trim();
  const message = String(req.body.message || '').trim();
  if (!title || title.length > 120 || !message || message.length > 1000) {
    throw httpError(400, 'Announcement title must be 1-120 characters and message 1-1000 characters');
  }
  const announcement = await store.createCohortAnnouncement({
    cohort_id: cohort.id, author_id: req.user.id, title, message,
  });
  const students = await store.listCohortStudents(cohort.id);
  for (const student of students) {
    await store.addNotification({
      user_id: student.id, type: 'cohort_announcement', message: `${title}: ${message}`, ref_id: announcement.id,
    });
  }
  res.status(201).json({ announcement, notified: students.length });
};
