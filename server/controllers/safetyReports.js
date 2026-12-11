const store = require('../data/store');
const { httpError } = require('../services/utils');

const CATEGORIES = ['bullying', 'harassment', 'unsafe_behavior', 'accessibility', 'other'];
const STATUSES = ['open', 'in_review', 'resolved'];

exports.create = async (req, res) => {
  const category = req.body.category;
  const details = String(req.body.details || '').trim();
  const classId = String(req.body.class_id || '').trim() || null;
  if (!CATEGORIES.includes(category)) throw httpError(400, 'Choose a valid report category');
  if (details.length < 10 || details.length > 5000) throw httpError(400, 'Report details must be 10-5000 characters');

  let cls = null;
  if (classId) {
    cls = await store.getClass(classId);
    if (!cls) throw httpError(404, 'Class not found');
    if (!(await store.isEnrolled(cls.id, req.user.id))) throw httpError(403, 'You are not enrolled in this class');
  }

  const report = await store.createSafetyReport({
    reporter_id: req.user.id, class_id: classId, category, details,
  });
  if (cls) {
    await store.addNotification({
      user_id: cls.professor_id, type: 'safety_report', message: `A new private safety report was submitted for ${cls.title}.`, ref_id: report.id,
    });
  }
  for (const admin of await store.listUsersByRole('admin')) {
    if (admin.college_id && admin.college_id !== req.user.college_id) continue;
    await store.addNotification({
      user_id: admin.id, type: 'safety_report', message: 'A new safety report needs review.', ref_id: report.id,
    });
  }
  res.status(201).json({ report: { id: report.id, category: report.category, status: report.status, created_at: report.created_at } });
};

exports.mine = async (req, res) => {
  res.json({ reports: await store.listSafetyReportsByStudent(req.user.id) });
};

exports.inbox = async (req, res) => {
  if (req.user.role === 'professor' && !req.user.college_id) {
    throw httpError(403, 'Your account must be associated with a college before reviewing reports.');
  }
  const reports = req.user.role === 'admin'
    ? req.user.college_id
      ? await store.listSafetyReportsForCollege(req.user.college_id)
      : await store.listAllSafetyReports()
    : await store.listSafetyReportsForProfessor(req.user.id);
  res.json({ reports });
};

exports.updateStatus = async (req, res) => {
  const report = await store.getSafetyReport(req.params.id);
  if (!report) throw httpError(404, 'Safety report not found');
  if (req.user.role === 'admin' && req.user.college_id) {
    const reporter = await store.getUser(report.reporter_id);
    if (!reporter || reporter.college_id !== req.user.college_id) throw httpError(404, 'Safety report not found');
  }
  if (req.user.role === 'professor') {
    if (!req.user.college_id) throw httpError(403, 'Your account must be associated with a college before reviewing reports.');
    if (!report.class_id) throw httpError(403, 'Only an administrator can review a report without a class');
    const cls = await store.getClass(report.class_id);
    if (!cls || cls.professor_id !== req.user.id) throw httpError(403, 'This report is not assigned to your class');
  }

  const status = req.body.status;
  if (!STATUSES.includes(status)) throw httpError(400, 'Status must be open, in_review or resolved');
  const updated = await store.updateSafetyReportStatus(report.id, status, req.user.id);
  await store.addNotification({
    user_id: report.reporter_id, type: 'safety_report_update', message: 'Your safety report status was updated.', ref_id: report.id,
  });
  res.json({ report: { id: updated.id, status: updated.status, updated_at: updated.updated_at } });
};
