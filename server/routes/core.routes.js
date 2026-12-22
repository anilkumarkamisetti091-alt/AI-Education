// Person 3's routes: auth, classes, parent portal, notifications, admin.  (Person 1's AI routes are in ai.routes.js)
const express = require('express');
const { asyncHandler: h } = require('../services/utils');
const auth = require('../controllers/auth');
const classes = require('../controllers/classes');
const parent = require('../controllers/parent');
const misc = require('../controllers/misc');
const admin = require('../controllers/admin');
const safetyReports = require('../controllers/safetyReports');
const communications = require('../controllers/communications');
const cohorts = require('../controllers/cohorts');
const fees = require('../controllers/fees');
const placements = require('../controllers/placements');

module.exports = ({ requireRole, requireCollege, requirePlatformAdmin, authLimiter }) => {
  const r = express.Router();
  const any = requireRole('student', 'professor', 'parent', 'admin');
  const allowPendingProfessor = (req, res, next) => {
    if (req.user?.role === 'professor' && !req.user.verified) req.allowUnverifiedProfessor = true;
    next();
  };

  // ----- auth & colleges (public) -----
  r.get('/colleges', h(admin.publicColleges));
  r.post('/auth/register', authLimiter, h(auth.register));
  r.post('/auth/login', authLimiter, h(auth.login));
  r.post('/auth/admin-login', authLimiter, h(auth.adminLogin));
  r.post('/auth/password-reset/request', authLimiter, h(auth.requestPasswordReset));
  r.post('/auth/password-reset/confirm', authLimiter, h(auth.confirmPasswordReset));
  r.get('/auth/me', h(auth.me));
  r.put('/profile', any, h(misc.updateProfile));
  r.delete('/profile/account', authLimiter, allowPendingProfessor, any, h(auth.deleteAccount));
  r.get('/profile/parent-sharing', requireRole('student'), requireCollege, h(communications.parentSharing));
  r.get('/admin/application/me', allowPendingProfessor, any, h(admin.myAdminApplication));
  r.post('/admin/application', allowPendingProfessor, any, h(admin.submitAdminApplication));

  // ----- classes -----
  r.post('/classes', requireRole('professor'), requireCollege, h(classes.create));
  r.get('/classes', requireRole('professor', 'student'), requireCollege, h(classes.list));
  r.post('/classes/join', requireRole('student'), requireCollege, h(classes.join));            // must be before /classes/:id
  r.get('/classes/:id', requireRole('professor', 'student'), requireCollege, h(classes.get));
  r.post('/classes/:id/materials', requireRole('professor'), requireCollege, h(classes.addMaterial));
  r.get('/classes/:id/analytics', requireRole('professor'), requireCollege, h(classes.analytics));
  r.get('/classes/:id/rules', requireRole('professor', 'student'), requireCollege, h(classes.listRules));
  r.post('/classes/:id/rules', requireRole('professor'), requireCollege, h(classes.addRule));
  r.post('/class-rules/:ruleId/acknowledge', requireRole('student'), requireCollege, h(classes.acknowledgeRule));
  r.get('/classes/:id/assignments', requireRole('professor', 'student'), requireCollege, h(classes.listAssignments));
  r.post('/classes/:id/assignments', requireRole('professor'), requireCollege, h(classes.createAssignment));
  r.post('/assignments/:assignmentId/submissions', requireRole('student'), requireCollege, h(classes.submitAssignment));
  r.get('/assignments/:assignmentId/submissions', requireRole('professor'), requireCollege, h(classes.assignmentSubmissions));
  r.put('/assignments/:assignmentId/submissions/:studentId', requireRole('professor'), requireCollege, h(classes.gradeSubmission));
  r.get('/classes/:id/attendance', requireRole('professor', 'student'), requireCollege, h(classes.classAttendance));
  r.put('/classes/:id/attendance/:studentId', requireRole('professor'), requireCollege, h(classes.recordAttendance));

  // ----- student safety reporting -----
  r.post('/safety-reports', requireRole('student'), h(safetyReports.create));
  r.get('/safety-reports/mine', requireRole('student'), h(safetyReports.mine));
  r.get('/safety-reports/inbox', requireRole('professor', 'admin'), h(safetyReports.inbox));
  r.put('/safety-reports/:id/status', requireRole('professor', 'admin'), h(safetyReports.updateStatus));

  // ----- college placement status (verified professors only) -----
  const professorWithCollege = [requireRole('professor'), requireCollege];
  r.get('/placements', ...professorWithCollege, h(placements.list));
  r.post('/placements', ...professorWithCollege, h(placements.create));
  r.put('/placements/:id', ...professorWithCollege, h(placements.update));
  r.delete('/placements/:id', ...professorWithCollege, h(placements.remove));

  // ----- parent portal -----
  r.post('/parent/link', requireRole('parent'), h(parent.link));
  r.get('/parent/children', requireRole('parent'), h(parent.children));
  r.get('/parent/children/:id/overview', requireRole('parent'), h(parent.overview));
  r.get('/parent/children/:id/fees', requireRole('parent'), h(fees.forParent));
  r.get('/links/pending', requireRole('student'), requireCollege, h(parent.pendingForStudent));
  r.put('/links/:id/approve', requireRole('student'), requireCollege, h(parent.approve));
  r.put('/links/:id/reject', requireRole('student'), requireCollege, h(parent.reject));
  r.put('/links/:id/sharing', requireRole('student'), requireCollege, h(communications.updateParentSharing));

  // ----- misc -----
  r.post('/notifications/read', any, h(misc.markRead));
  r.get('/students/:id/progress', requireRole('student', 'parent', 'professor', 'admin'), h(misc.studentProgress));

  // ----- admin -----
  const adminOnly = requireRole('admin');
  r.get('/admin/users', adminOnly, h(admin.users));
  r.put('/admin/users/:id/status', adminOnly, h(admin.setUserStatus));
  r.put('/admin/users/:id/college', adminOnly, requirePlatformAdmin, h(admin.assignUserCollege));
  r.delete('/admin/users/:id', adminOnly, h(admin.deleteManagedUser));
  r.get('/admin/professors', adminOnly, h(admin.professors));
  r.post('/admin/professors/:id/verify', adminOnly, h(admin.verify));
  r.get('/admin/student-reports', adminOnly, h(admin.studentReports));
  r.get('/admin/colleges', adminOnly, requirePlatformAdmin, h(admin.colleges));
  r.post('/admin/colleges', adminOnly, requirePlatformAdmin, h(admin.createCollege));
  r.get('/admin/applications', adminOnly, requirePlatformAdmin, h(admin.adminApplications));
  r.get('/admin/applications/:id/images', adminOnly, requirePlatformAdmin, h(admin.adminApplicationImage));
  r.put('/admin/applications/:id', adminOnly, requirePlatformAdmin, h(admin.reviewAdminApplication));
  r.get('/admin/stats', adminOnly, requirePlatformAdmin, h(admin.stats));
  r.get('/admin/professor-analytics', adminOnly, requirePlatformAdmin, h(admin.professorAnalytics));
  r.get('/admin/outbox', adminOnly, requirePlatformAdmin, h(admin.outbox));
  r.get('/admin/cohorts', adminOnly, requirePlatformAdmin, h(cohorts.list));
  r.post('/admin/cohorts', adminOnly, requirePlatformAdmin, h(cohorts.create));
  r.get('/admin/cohorts/:id/students', adminOnly, requirePlatformAdmin, h(cohorts.members));
  r.post('/admin/cohorts/:id/students/:studentId', adminOnly, requirePlatformAdmin, h(cohorts.addStudent));
  r.delete('/admin/cohorts/:id/students/:studentId', adminOnly, requirePlatformAdmin, h(cohorts.removeStudent));
  r.post('/admin/cohorts/:id/announcements', adminOnly, requirePlatformAdmin, h(cohorts.announce));
  r.get('/admin/fees', adminOnly, requirePlatformAdmin, h(fees.listAdmin));
  r.post('/admin/fees', adminOnly, requirePlatformAdmin, h(fees.create));
  r.put('/admin/fees/:id/receive', adminOnly, requirePlatformAdmin, h(fees.receive));
  r.get('/fees/mine', requireRole('student'), h(fees.mine));
  r.post('/admin/run/weekly-reports', adminOnly, requirePlatformAdmin, h(admin.runWeekly));
  r.post('/admin/run/alerts', adminOnly, requirePlatformAdmin, h(admin.runAlerts));
  r.post('/admin/run/fee-reminders', adminOnly, requirePlatformAdmin, h(admin.runFeeReminders));

  return r;
};
