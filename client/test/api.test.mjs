// npm test
// 1) checks every text key exists in all 4 languages   2) runs the whole app flow against the mock backend
// 3) if REAL_API=http://localhost:5000/api is set, also runs student/professor flows against the real backend
import fs from 'node:fs';
import path from 'node:path';
import en from '../src/locales/en.js';
import te from '../src/locales/te.js';
import hi from '../src/locales/hi.js';
import ta from '../src/locales/ta.js';
import kn from '../src/locales/kn.js';
import ml from '../src/locales/ml.js';
import bn from '../src/locales/bn.js';
import mr from '../src/locales/mr.js';
import gu from '../src/locales/gu.js';
import pa from '../src/locales/pa.js';
import or from '../src/locales/or.js';
import { mockRequest } from '../src/api/mock.js';

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failed++; };

// ---------- 1. translations ----------
console.log('\n[1] Translations');
const englishFallbackKeys = new Set([
  'classRules', 'noRules', 'acknowledge', 'acknowledged', 'addRule', 'ruleTitle', 'ruleDetails',
  'assignments', 'noAssignments', 'due', 'createAssignment', 'assignmentTitle', 'instructions',
  'viewSubmissions', 'submitted', 'grade', 'submission', 'submitWork', 'feedback', 'saveGrade',
  'attendance', 'markAttendance', 'attendanceNotRecorded', 'attendanceStatus', 'present', 'absent', 'late', 'excused',
  'largeText', 'highContrast', 'lowData', 'readAloud', 'stopReading', 'onlineStatus', 'offlineStatus',
  'safetyReports', 'safetyInbox', 'safetyUrgentTitle', 'safetyUrgentHelp', 'safetyPrivacy', 'reportClass',
  'adminOnly', 'reportCategory', 'chooseCategory', 'bullying', 'harassment', 'unsafe_behavior',
  'accessibility', 'other', 'reportDetails', 'reportIdentityNote', 'sendReport', 'myReports', 'noReports',
  'open', 'in_review', 'status', 'reportedBy', 'safetyReviewNote',
  'acknowledgementProgress', 'attendanceDate',
  'admin',
  'createAccount', 'shareFeeReminders',
  'fees', 'feeRecords', 'noFeeRecords', 'feeManagement', 'feePrivacy', 'chooseStudent',
  'feeDescription', 'amountInr', 'dueDate', 'addFee', 'receipt', 'receiptNumber', 'receiptDate', 'markReceived',
  'feesNotShared', 'paid', 'parentSharing', 'parentSharingScope', 'noApprovedParents',
  'shareFeeReminders', 'shareFeePortal', 'collegeCohorts', 'cohortPrivacy',
  'cohortName', 'department', 'academicYear', 'createCohort', 'noCohorts', 'selectCohort',
  'addToCohort', 'noCohortStudents', 'remove', 'notifiedStudents',
  'sendCohortNotice', 'announcementTitle', 'announcementMessage', 'cohortDeliveryNote', 'sendAnnouncement',
  'professorAnalytics', 'professorAnalyticsNote', 'noProfessors', 'teachingClasses', 'studentsTaught',
  'studentProgressAverage', 'attendanceRecorded', 'assignmentsGraded', 'averageAssignmentGrade',
  'doubtsAnswered', 'averageResponseTime', 'resourcesShared',
  'f6t', 'f6d', 'careerGuides', 'careerGuidesSubtitle', 'exploreGuides', 'aiCareerRoadmap',
  'backToGuides', 'saveGuide', 'savedGuide', 'removeSavedGuide', 'savedOnly', 'buildMyRoadmap',
  'demand', 'careerPathway', 'keySubjects', 'coreSkills', 'entranceExams', 'recommendedDegrees',
  'careerRoles', 'projectIdeas', 'nextStepsWithEduConnect', 'suggestedFocus', 'careerToolsHint',
  'practiceQuiz', 'planExamPrep', 'searchCareers', 'searchCareersPlaceholder', 'educationStage',
  'allStages', 'allStreams', 'noCareerGuidesMatch', 'viewGuide', 'careerRoadmapHint',
  'currentStreamSubjects', 'streamPlaceholder', 'yourInterests', 'interestsPlaceholder',
  'yourStrengths', 'strengthsPlaceholder', 'targetCareerOptional', 'targetCareerPlaceholder',
  'generateRoadmap', 'roadmapFor', 'yourCareerRoadmap', 'weakTopicsIncluded',
  'recommendedMatches', 'actionTimeline', 'skillsToBuild', 'examsAndDegrees',
  'placements', 'placementsSubtitle', 'placementsProfessorOnlyNote', 'addPlacementRecord',
  'editPlacementRecord', 'placementTotal', 'placementRate', 'avgPackageLpa', 'highestPackageLpa',
  'placementStatus_placed', 'placementStatus_interviewing', 'placementStatus_offer_pending',
  'placementStatus_higher_studies', 'placementStatus_not_placed', 'linkCollegeStudentOptional',
  'manualEntry', 'studentNamePlaceholder', 'departmentPlaceholder', 'graduationYear',
  'company', 'companyPlaceholder', 'jobRole', 'jobRolePlaceholder', 'packageLpa',
  'placementDate', 'placementNotes', 'placementNotesPlaceholder', 'searchPlacements',
  'searchPlacementsPlaceholder', 'allStatuses', 'allDepartments', 'allYears',
  'noPlacementRecords', 'noPlacementMatches', 'placementAdded', 'placementUpdated',
  'placementDeleted', 'confirmDeletePlacement', 'saveChanges', 'cancel', 'edit', 'delete', 'actions',
]);
for (const [name, d] of Object.entries({ te, hi, ta, kn, ml, bn, mr, gu, pa, or })) {
  const missing = Object.keys(en).filter((k) => k !== 'appName' && !(k in d) && !englishFallbackKeys.has(k));
  ok(missing.length === 0, `${name}: all keys present` + (missing.length ? ` (missing: ${missing.join(', ')})` : ''));
}
const files = [];
(function walk(dir) { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); fs.statSync(p).isDirectory() ? walk(p) : /\.jsx?$/.test(f) && files.push(p); } })('src');
const used = new Set();
for (const f of files) for (const m of fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').matchAll(/\bt\(\s*['"]([A-Za-z_]+)['"]\s*\)/g)) used.add(m[1]);
for (const k of ['status_ai', 'status_escalated', 'status_resolved', 'easy', 'medium', 'hard', 'student', 'professor', 'parent', 'pending', 'resolved',
  'dashboard', 'doubts', 'quizzes', 'planner', 'inbox', 'createQuiz', 'linkChild', 'classes', 'createClass', 'joinClass']) used.add(k); // keys used through variables
const undefinedKeys = [...used].filter((k) => !(k in en));
ok(undefinedKeys.length === 0, `every t('key') used in the code exists in English` + (undefinedKeys.length ? ` (undefined: ${undefinedKeys.join(', ')})` : ''));

// ---------- 2. mock backend ----------
console.log('\n[2] Mock backend flow');
const S = { devUserId: 's1' }, P = { devUserId: 'p1' }, PAR = { devUserId: 'par1' };
const call = (m, p, b, s) => mockRequest(m, p, b, s);
const rejects = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

let { doubt } = await call('POST', '/doubts', { question: 'Solve 2x+3=11', language: 'te' }, S);
ok(doubt.status === 'ai', 'student asks a doubt, AI answers');
ok((await call('POST', `/doubts/${doubt.id}/escalate`, {}, S)).doubt.status === 'escalated', 'student clicks Ask Professor');
const hard = (await call('POST', '/doubts', { question: 'please escalate' }, S)).doubt;
ok(hard.status === 'escalated' && hard.escalated_reason === 'low_confidence', 'low-confidence doubt auto-escalates');
ok((await call('GET', '/doubts/inbox?status=escalated', null, P)).doubts.length === 2, 'professor inbox shows 2 doubts');
ok((await call('GET', '/notifications', null, P)).unread >= 2, 'professor got notifications');
ok((await call('POST', `/doubts/${doubt.id}/reply`, { message: 'Subtract 3 first' }, P)).doubt.status === 'resolved', 'professor replies, doubt resolved');
ok((await call('GET', `/doubts/${doubt.id}`, null, S)).replies.length === 1, 'student sees the reply');
ok((await call('GET', '/notifications', null, S)).unread >= 1, 'student got reply notification');

const { quiz } = await call('POST', '/quizzes/generate', { topic: 'Quadratic Equations', numQuestions: 4 }, S);
ok(quiz.questions.length === 4 && quiz.questions[0].correct_index === undefined, 'quiz generated, answers hidden from student');
ok((await call('POST', '/quizzes/generate', { topic: 'Algebra', numQuestions: 100 }, S)).quiz.questions.length === 100,
  'mock quiz generation honors the 100-question limit');
ok((await rejects(() => call('POST', '/quizzes/generate', { topic: 'Algebra', numQuestions: 101 }, S)))?.status === 400,
  'mock quiz generation rejects counts above the limit');
const res = await call('POST', `/quizzes/${quiz.id}/attempt`, { answers: [0, 1, null, 3] }, S);
ok(res.total === 4 && res.review.length === 4, `quiz graded (${res.score}/${res.total})`);
ok((await rejects(() => call('POST', `/quizzes/${quiz.id}/attempt`, { answers: [0] }, S)))?.status === 400, 'wrong number of answers rejected');

const { plan } = await call('POST', '/planner/generate', { subjects: [{ name: 'Maths', examDate: '2027-01-10' }], dailyHours: 3 }, S);
ok(plan.days.length === 7, 'study plan has 7 days');
ok((await call('GET', '/planner/me', null, S)).plan.days.length === 7, 'saved plan can be loaded again');

const cg = await call('GET', '/careers/guides', null, S);
ok(cg.guides.length >= 3 && cg.streams.length > 0 && cg.stages.length > 0, 'career guides catalog returned');
ok((await call('GET', '/careers/guides?stream=healthcare', null, S)).guides.every((g) => g.stream === 'healthcare'), 'career guides filter by stream');
ok((await call('GET', '/careers/guides/software-ai-engineering', null, S)).guide.title === 'Software & AI Engineering', 'single career guide returned');
const cr = await call('POST', '/careers/roadmap', { currentStage: 'after_12', stream: 'MPC', interests: 'coding and math' }, S);
ok(cr.roadmap.phases.length >= 2 && cr.roadmap.skills_to_build.length > 0, 'AI career roadmap generated');
ok((await call('GET', '/careers/roadmap/me', null, S)).roadmap.target_career === cr.roadmap.target_career, 'saved career roadmap can be loaded again');

ok((await rejects(() => call('GET', '/placements', null, S)))?.status === 403, 'student cannot view college placements');
ok((await rejects(() => call('POST', '/placements', { student_name: 'Ravi', department: 'CSE', graduation_year: '2026', status: 'placed' }, S)))?.status === 403, 'student cannot add college placements');
ok((await rejects(() => call('GET', '/placements', null, PAR)))?.status === 403, 'parent cannot view college placements');
const plCreated = await call('POST', '/placements', { student_name: 'Ravi', department: 'CSE', graduation_year: '2026', status: 'placed', company: 'Zoho', package_lpa: 8.5 }, P);
ok(plCreated.record.company === 'Zoho', 'professor can create a placement record');
const plList = await call('GET', '/placements', null, P);
ok(plList.summary.placed === 1 && plList.summary.placement_rate === 100 && plList.summary.average_package_lpa === 8.5, 'professor sees placement summary');
ok((await call('PUT', `/placements/${plCreated.record.id}`, { ...plCreated.record, status: 'offer_pending', package_lpa: null }, P)).record.status === 'offer_pending', 'professor can update a placement record');
await call('DELETE', `/placements/${plCreated.record.id}`, {}, P);
ok((await call('GET', '/placements', null, P)).records.length === 0, 'professor can delete a placement record');

const ins = await call('GET', '/insights/me', null, S);
ok(ins.weak_areas.length > 0 && 'progress' in ins, 'insights: progress + weak areas');
ok(typeof (await call('POST', '/insights/me/report-preview', { language: 'hi' }, S)).report === 'string', 'parent report preview');

const kids = (await call('GET', '/parent/children', null, PAR)).children;
ok(kids.length === 1, 'parent sees linked child');
ok((await call('GET', `/parent/children/${kids[0].id}/overview`, null, PAR)).report.length > 0, 'parent overview + weekly report');
ok((await rejects(() => call('GET', '/parent/children/someone-else/overview', null, PAR)))?.status === 403, 'parent cannot see another child');
ok((await rejects(() => call('GET', '/insights/me', null, null)))?.status === 401, 'not logged in is rejected');
const linkRes = await call('POST', '/parent/link', { identifier: 'RAVI01' }, { devUserId: 'par1' });
ok(linkRes.status === 'pending', 'parent link request by invite code');
const pend = (await call('GET', '/links/pending', null, S)).requests;
ok(pend.length === 1, 'student sees the request');
ok((await call('PUT', `/links/${pend[0].id}/approve`, {}, S)).status === 'approved', 'student approves the request');
ok((await call('POST', '/notifications/read', {}, S)).ok === true, 'notifications can be marked read');
ok((await call('GET', '/auth/me', null, S)).user.invite_code === 'RAVI01', 'student has an invite code');
const reg = await call('POST', '/auth/register', { name: 'Test', email: 't@x.com', password: 'secret1', role: 'student', language: 'ta' }, null);
ok(reg.user.role === 'student', 'registration works');
ok((await rejects(() => call('POST', '/auth/register', { name: 'Test', email: 'invalid', password: 'secret1', role: 'student' }, null)))?.status === 400,
  'invalid email rejected');

// ---------- 3. real backend (optional) ----------
if (process.env.REAL_API) {
  console.log('\n[3] Real backend at ' + process.env.REAL_API);
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] };
  globalThis.__EC_API_BASE__ = process.env.REAL_API;
  const { api } = await import('../src/api/client.js');
  const as = (id) => localStorage.setItem('ec_session', JSON.stringify({ devUserId: id, user: { id } }));

  as('s1');
  const d = (await api.doubts.create({ question: 'Solve 2x + 3 = 11', language: 'te' })).doubt;
  ok(!!d.ai_answer, 'real: doubt created through the API client');
  await api.doubts.escalate(d.id);
  const q = (await api.quizzes.generate({ topic: 'Algebra', numQuestions: 3, difficulty: 'easy', language: 'en' })).quiz;
  const r = await api.quizzes.attempt(q.id, [0, 0, 0]);
  ok(r.total === 3, 'real: quiz generate + attempt');
  ok((await api.planner.generate({ subjects: [{ name: 'Maths', examDate: '2027-02-01' }], dailyHours: 2, language: 'en' })).plan.days.length > 0, 'real: planner');
  ok('weak_areas' in (await api.insights.me()), 'real: insights');
  ok(typeof (await api.insights.reportPreview('en')).report === 'string', 'real: report preview');
  as('p1');
  const inbox = (await api.doubts.inbox('escalated')).doubts;
  ok(inbox.some((x) => x.id === d.id), 'real: professor sees the escalated doubt');
  ok((await api.doubts.reply(d.id, 'Subtract 3, then divide by 2')).doubt.status === 'resolved', 'real: professor reply');
  as('s1');
  ok((await api.notifications.list()).notifications.length > 0, 'real: notifications endpoint');
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
