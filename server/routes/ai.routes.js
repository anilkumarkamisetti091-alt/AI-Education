// Mount in the main server with:  app.use('/api', require('./routes/ai.routes')({ requireRole }));
// `requireRole` comes from Person 3's real auth middleware (JWT). Person 1 never touches auth code.
const express = require('express');
const { asyncHandler: h } = require('../services/utils');
const doubts = require('../controllers/doubts');
const quizzes = require('../controllers/quizzes');
const planner = require('../controllers/planner');
const insights = require('../controllers/insights');
const notifications = require('../controllers/notifications');
const careers = require('../controllers/careers');

module.exports = ({ requireRole, requireCollege }) => {
  const r = express.Router();
  const student = requireRole('student');
  const professor = requireRole('professor');

  // Doubts   (fixed paths like /inbox and /mine must come BEFORE /:id)
  r.post('/doubts', student, h(doubts.createDoubt));
  r.get('/doubts/mine', student, h(doubts.myDoubts));
  r.get('/doubts/inbox', professor, requireCollege, h(doubts.inbox));
  r.get('/doubts/:id', requireRole('student', 'professor'), h(doubts.getDoubt));
  r.post('/doubts/:id/escalate', student, h(doubts.escalateDoubt));
  r.post('/doubts/:id/reply', professor, requireCollege, h(doubts.replyDoubt));

  // Quizzes
  r.post('/quizzes/generate', requireRole('student', 'professor'), h(quizzes.generateQuiz));
  r.get('/quizzes/:id', requireRole('student', 'professor'), h(quizzes.getQuiz));
  r.post('/quizzes/:id/attempt', student, h(quizzes.attemptQuiz));

  // Study planner
  r.post('/planner/generate', student, h(planner.generatePlan));
  r.get('/planner/me', student, h(planner.myPlan));

  // Insights
  r.get('/insights/me', student, h(insights.myInsights));
  r.post('/insights/me/report-preview', student, h(insights.reportPreview));

  // Career guides & AI career roadmap (personal learning tool; available without college assignment)
  r.get('/careers/guides', requireRole('student', 'professor', 'parent', 'admin'), h(careers.listGuides));
  r.get('/careers/guides/:id', requireRole('student', 'professor', 'parent', 'admin'), h(careers.getGuide));
  r.post('/careers/roadmap', student, h(careers.generateRoadmap));
  r.get('/careers/roadmap/me', student, h(careers.myRoadmap));

  // Notifications (any logged-in role)
  r.get('/notifications', requireRole('student', 'professor', 'parent'), h(notifications.list));

  return r;
};
