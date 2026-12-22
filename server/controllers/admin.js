// Admin: verify professors, platform stats, message log, run automation on demand
const store = require('../data/store');
const { runWeeklyReports, runAlerts, runFeeReminders } = require('../services/automation');
const { httpError } = require('../services/utils');
const { isValidEmail, hasMailDomain } = require('../services/validation');
const { encryptImage, decryptImage } = require('../services/adminDocuments');
const { scanIdCard } = require('../services/idCardScanner');

const isPlatformAdmin = (user) => user.role === 'admin' && !user.college_id;

function requirePlatformAdmin(user) {
  if (!isPlatformAdmin(user)) throw httpError(403, 'Only the platform owner can manage colleges and administrator applications');
}

// GET /admin/professors?status=pending|verified|all
exports.professors = async (req, res) => {
  const status = req.query.status || 'pending';
  const all = req.user.college_id
    ? (await store.listUsersForCollege(req.user.college_id)).filter((user) => user.role === 'professor')
    : await store.listUsersByRole('professor');
  const colleges = await store.listColleges();
  const collegeNames = new Map(colleges.map((college) => [college.id, college.name]));
  const list = all.filter((p) => status === 'all' || (status === 'verified' ? p.verified : !p.verified));
  res.json({
    professors: list.map((p) => ({
      id: p.id, name: p.name, email: p.email, subjects: p.subjects,
      verified: p.verified, active: p.active, college_id: p.college_id || null,
      college_name: collegeNames.get(p.college_id) || null, created_at: p.created_at,
    })),
  });
};

// GET /admin/student-reports
exports.studentReports = async (req, res) => {
  const reports = await store.listStudentReports(req.user.college_id || null);
  res.json({ students: reports });
};

// POST /admin/professors/:id/verify
exports.verify = async (req, res) => {
  const p = await store.getUser(req.params.id);
  if (!p || p.role !== 'professor' || (req.user.college_id && p.college_id !== req.user.college_id)) {
    throw httpError(404, 'Professor not found');
  }
  await store.updateUser(p.id, { verified: true });
  await store.addNotification({ user_id: p.id, type: 'verified', message: 'Your professor account is verified. You can now create classes.' });
  res.json({ ok: true });
};

// GET /admin/users
exports.users = async (_req, res) => {
  const users = _req.user.college_id
    ? await store.listUsersForCollege(_req.user.college_id)
    : await store.listAllUsers();
  const colleges = await store.listColleges();
  const collegeNames = new Map(colleges.map((college) => [college.id, college.name]));
  res.json({
    users: users.map(({ id, name, email, role, active, verified, college_id, created_at }) =>
      ({ id, name, email, role, active, verified, college_id, college_name: collegeNames.get(college_id) || null, created_at })),
  });
};

// PUT /admin/users/:id/status { active }
exports.setUserStatus = async (req, res) => {
  const active = req.body?.active;
  if (typeof active !== 'boolean') throw httpError(400, 'Active status must be true or false');
  if (!active && req.params.id === req.user.id) throw httpError(409, 'You cannot suspend your own administrator account');
  const existing = await store.getUser(req.params.id);
  if (!existing || (req.user.college_id && existing.college_id !== req.user.college_id)) {
    throw httpError(404, 'User not found');
  }
  const user = await store.setUserActive(req.params.id, active);
  if (user === null) throw httpError(404, 'User not found');
  if (user === false) throw httpError(409, 'The last active administrator cannot be suspended');
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active } });
};

exports.assignUserCollege = async (req, res) => {
  requirePlatformAdmin(req.user);
  const collegeId = String(req.body?.college_id || '');
  if (!collegeId) throw httpError(400, 'Choose a college');
  const user = await store.assignUserToCollege(req.params.id, collegeId);
  if (user === null) throw httpError(404, 'User not found');
  if (user === false) throw httpError(409, 'Only unassigned non-administrator accounts can be assigned to a college');
  res.json({ user: { id: user.id, college_id: user.college_id } });
};

// DELETE /admin/users/:id
exports.deleteManagedUser = async (req, res) => {
  if (req.params.id === req.user.id) throw httpError(409, 'Use account settings to delete your own account');
  const existing = await store.getUser(req.params.id);
  if (!existing || (req.user.college_id && existing.college_id !== req.user.college_id)) throw httpError(404, 'User not found');
  const deleted = await store.deleteUser(req.params.id);
  if (!deleted) throw httpError(409, 'The last active administrator cannot be deleted');
  res.status(204).end();
};

exports.publicColleges = async (_req, res) => {
  const colleges = (await store.listColleges())
    .filter((college) => college.active)
    .map(({ id, name, email_domain }) => ({ id, name, email_domain }));
  res.json({ colleges });
};

exports.colleges = async (req, res) => {
  requirePlatformAdmin(req.user);
  res.json({ colleges: await store.listColleges() });
};

exports.createCollege = async (req, res) => {
  requirePlatformAdmin(req.user);
  const name = String(req.body?.name || '').trim();
  const emailDomain = String(req.body?.email_domain || '').trim().toLowerCase().replace(/^@/, '');
  if (!name || name.length > 150) throw httpError(400, 'College name must be 1-150 characters');
  if (!isValidEmail(`admin@${emailDomain}`) || !(await hasMailDomain(`admin@${emailDomain}`))) {
    throw httpError(400, 'Enter a college email domain that has active mail-routing DNS records');
  }
  const colleges = await store.listColleges();
  if (colleges.some((college) => college.name.toLowerCase() === name.toLowerCase() ||
      college.email_domain.toLowerCase() === emailDomain)) {
    throw httpError(409, 'A college with this name or email domain is already configured');
  }
  res.status(201).json({ college: await store.createCollege({ name, email_domain: emailDomain }) });
};

exports.adminApplications = async (req, res) => {
  requirePlatformAdmin(req.user);
  res.json({ applications: await store.listPendingAdminApplications() });
};

exports.adminApplicationImage = async (req, res) => {
  requirePlatformAdmin(req.user);
  const application = await store.getAdminApplication(req.params.id);
  if (!application) throw httpError(404, 'Administrator application not found');
  res.json({
    id_image: decryptImage(application, 'id_image'),
    authority_image: application.authority_image_ciphertext ? decryptImage(application, 'authority_image') : null,
  });
};

exports.myAdminApplication = async (req, res) => {
  res.json({ application: await store.getAdminApplicationByUser(req.user.id) });
};

exports.submitAdminApplication = async (req, res) => {
  if (req.user.role === 'admin') throw httpError(409, 'This account is already an administrator');
  if (!req.user.active) {
    throw httpError(403, 'An active account is required');
  }
  const existing = await store.getAdminApplicationByUser(req.user.id);
  if (existing?.status === 'pending') throw httpError(409, 'Your administrator application is already being reviewed');
  const idImage = encryptImage(req.body?.id_image);
  const authorityImage = req.body?.authority_image ? encryptImage(req.body.authority_image) : null;
  let collegeName = null;
  if (req.user.college_id) {
    const colleges = await store.listColleges();
    collegeName = colleges.find((c) => c.id === req.user.college_id)?.name || null;
  }
  const scanReport = await scanIdCard({
    dataUrl: req.body.id_image,
    applicantName: req.user.name,
    applicantEmail: req.user.email,
    collegeName,
  });
  const application = await store.saveAdminApplication({
    user_id: req.user.id,
    college_id: req.user.college_id || null,
    id_image: idImage,
    authority_image: authorityImage,
    scan_report: scanReport,
  });
  res.status(201).json({ application });
};

exports.reviewAdminApplication = async (req, res) => {
  requirePlatformAdmin(req.user);
  const decision = req.body?.decision;
  if (!['approve', 'reject'].includes(decision)) throw httpError(400, 'Decision must be approve or reject');
  const reviewNote = String(req.body?.review_note || '').trim().slice(0, 500) || null;
  const assignCollegeId = req.body?.college_id ? String(req.body.college_id).trim() : null;
  const application = await store.decideAdminApplication(req.params.id, {
    approved: decision === 'approve',
    reviewed_by: req.user.id,
    review_note: reviewNote,
    assign_college_id: assignCollegeId,
  });
  if (application === 'COLLEGE_REQUIRED') {
    throw httpError(400, 'Select a college to assign before approving this administrator application');
  }
  if (application === 'COLLEGE_NOT_FOUND') {
    throw httpError(404, 'Selected college was not found');
  }
  if (!application) throw httpError(409, 'This application is no longer available for review');
  await store.addNotification({
    user_id: application.user_id,
    type: decision === 'approve' ? 'admin_application_approved' : 'admin_application_rejected',
    message: decision === 'approve'
      ? 'Your college administrator application was approved. Sign in through the administrator login.'
      : 'Your college administrator application was not approved.',
  });
  res.json({ application });
};

// GET /admin/stats
exports.stats = async (req, res) => res.json(await store.stats());
exports.professorAnalytics = async (req, res) => res.json({ professors: await store.listProfessorActivityMetrics() });

// GET /admin/outbox   -> every email message the system sent or logged
exports.outbox = async (req, res) => res.json({ messages: await store.listOutbox(Number(req.query.limit) || 50) });

// POST /admin/run/weekly-reports   { force?: true }   and   POST /admin/run/alerts
exports.runWeekly = async (req, res) => res.json(await runWeeklyReports({ force: !!req.body.force }));
exports.runAlerts = async (req, res) => res.json(await runAlerts({ force: !!req.body.force }));
exports.runFeeReminders = async (req, res) => res.json(await runFeeReminders({ force: !!req.body.force }));
