// Parent portal + parent/student link approval (privacy: a parent sees ONLY approved children)
const store = require('../data/store');
const { computeInsights } = require('../services/analytics');
const { generateParentReport } = require('../services/report');
const { httpError } = require('../services/utils');

const REPORT_FRESH_HOURS = 6; // reuse a recent report instead of calling the AI on every page view

// POST /parent/link   { identifier: student email or invite code }
exports.link = async (req, res) => {
  if (!req.user.college_id) {
    throw httpError(403, 'Your account must be associated with a college before you can link to students.');
  }
  const ident = String(req.body.identifier || '').trim();
  if (!ident) throw httpError(400, 'Enter the student email or invite code');

  const student = ident.includes('@') ? await store.getUserByEmail(ident) : await store.getUserByInvite(ident.toUpperCase());
  if (!student || student.role !== 'student') throw httpError(404, 'No student found with that email or code');
  if (!req.user.college_id || req.user.college_id !== student.college_id) {
    throw httpError(404, 'No student found with that email or code');
  }

  const existing = await store.findLink(req.user.id, student.id);
  if (existing?.status === 'approved') throw httpError(400, 'This child is already linked to your account');
  if (existing?.status === 'pending') return res.json({ status: 'pending' });

  const status = process.env.AUTO_APPROVE_LINKS === '1' ? 'approved' : 'pending'; // auto-approve is for demos only
  if (existing) await store.setLinkStatus(existing.id, status);
  else await store.createLink(req.user.id, student.id, status);

  if (status === 'pending') {
    await store.addNotification({ user_id: student.id, type: 'link_request', message: `${req.user.name} wants to view your progress. Approve in your dashboard.`, ref_id: req.user.id });
  }
  res.status(201).json({ status });
};

// GET /parent/children  -> approved children only
exports.children = async (req, res) => {
  const kids = await store.listApprovedChildren(req.user.id);
  res.json({ children: kids.map((c) => ({ id: c.id, name: c.name })) });
};

// GET /parent/children/:id/overview
exports.overview = async (req, res) => {
  const childId = req.params.id;
  if (!(await store.isApprovedLink(req.user.id, childId))) throw httpError(403, 'This child is not linked to your account');
  const child = await store.getUser(childId);
  const insights = await computeInsights(childId);

  let report = await store.getLatestReport(childId, req.user.language, REPORT_FRESH_HOURS);
  if (!report) {
    const text = await generateParentReport(childId, req.user.language);
    report = await store.saveReport({ student_id: childId, language: req.user.language, text });
  }
  res.json({ child: { id: child.id, name: child.name }, ...insights, report: report.text });
};

// ---------- the student's side of linking ----------

// GET /links/pending   (student) -> who is asking to see my progress
exports.pendingForStudent = async (req, res) => {
  res.json({ requests: await store.listPendingLinksForStudent(req.user.id) });
};

async function decide(req, res, status) {
  const link = await store.getLink(req.params.id);
  if (!link || link.student_id !== req.user.id) throw httpError(404, 'Request not found');
  const parent = await store.getUser(link.parent_id);
  if (!req.user.college_id || !parent || parent.college_id !== req.user.college_id) {
    throw httpError(404, 'Request not found');
  }
  if (link.status !== 'pending') throw httpError(400, `This request is already ${link.status}`);
  await store.setLinkStatus(link.id, status);
  if (status === 'approved') {
    await store.addNotification({ user_id: link.parent_id, type: 'link_approved', message: `${req.user.name} approved your request. You can now see their progress.`, ref_id: req.user.id });
  }
  res.json({ status });
}
exports.approve = (req, res) => decide(req, res, 'approved');
exports.reject = (req, res) => decide(req, res, 'rejected');
