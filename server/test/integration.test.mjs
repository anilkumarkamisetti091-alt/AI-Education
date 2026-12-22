// npm test  ->  starts the whole server on a throw-away in-memory database and checks every feature
process.env.DB_PATH = ':memory:';
process.env.AI_MOCK = '1';
process.env.JWT_SECRET = 'test-secret';
process.env.ID_DOCUMENT_SECRET = '0123456789abcdef'.repeat(4);
process.env.ENABLE_CRON = '0';
process.env.ALLOW_PUBLIC_ADMIN_REGISTRATION = '1';
delete process.env.ALLOW_DEV_HEADER;
delete process.env.AUTO_VERIFY_PROFESSORS;
delete process.env.AUTO_APPROVE_LINKS;

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const validation = require('../services/validation.js');
const hasMailDomain = validation.hasMailDomain;
validation.hasMailDomain = async (email) => !email.endsWith('@no-mail.invalid');
const { createApp } = require('../app.js');
const { seed } = require('../seed.js');
const store = require('../data/store.js');
const bcrypt = require('bcryptjs');
const { signToken } = require('../middleware/auth.js');
const notify = require('../services/notify.js');
const { LANGUAGES } = require('../services/constants.js');
const { langName } = require('../services/prompts.js');

process.env.SMTP_HOST = 'test.smtp.invalid';
const sentAuthCodes = [];
notify.sendAuthEmail = async (email, { subject, text }) => {
  const code = text.match(/code is (\d{6})\./)?.[1];
  if (!code) throw new Error('Auth email did not contain a six-digit code');
  sentAuthCodes.push({ email, subject, code });
};

await seed();
const primaryCollege = await store.createCollege({ name: 'Test College One', email_domain: 'college-one.test' });
const otherCollege = await store.createCollege({ name: 'Test College Two', email_domain: 'college-two.test' });
const storedCollegeLookup = store.getCollegeByEmailDomain.bind(store);
store.getCollegeByEmailDomain = async (domain) => {
  if (domain === 'outside-college.test' || domain === 'unconfigured.test') return null;
  if (domain === 'college-two.test') return otherCollege;
  return primaryCollege;
};
for (const user of await store.listAllUsers()) {
  if (user.role !== 'admin' && !user.college_id) await store.assignUserToCollege(user.id, primaryCollege.id);
}
const server = createApp().listen(0);
const base = `http://localhost:${server.address().port}/api`;

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failed++; };
const section = (t) => console.log('\n' + t);

async function call(method, path, { token, body, dev } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(dev ? { 'x-user-id': dev } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {}; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}
const lastCodeFor = (email) => [...sentAuthCodes].reverse().find((sent) => sent.email === email.toLowerCase())?.code;
const registerAccount = (body) => call('POST', '/auth/register', { body });
const login = async (email, password = 'demo1234') => (await call('POST', '/auth/login', { body: { email, password } })).data.token;
const loginAdmin = async (email, password = 'demo1234') => (await call('POST', '/auth/admin-login', { body: { email, password } })).data.token;

try {
  // ---------------------------------------------------------------- auth
  section('[1] Auth and security');
  ok(Object.keys(LANGUAGES).length === 11 && LANGUAGES.gu === 'Gujarati' && langName('or') === 'Odia',
    'AI prompts recognize all 11 supported languages');
  ok((await storedCollegeLookup('college-one.test'))?.id === primaryCollege.id &&
    (await storedCollegeLookup('COLLEGE-ONE.TEST'))?.id === primaryCollege.id,
  'college email domains resolve case-insensitively');
  ok(await hasMailDomain('user@example.test', {
    resolveMx: async () => [{ exchange: 'mx.example.test' }],
  }), 'email domain is accepted when it has an MX server');
  ok(await hasMailDomain('user@example.test', {
    resolveMx: async () => { throw Object.assign(new Error(), { code: 'ENODATA' }); },
    lookup: async () => ({ address: '192.0.2.1' }),
  }), 'email domain falls back to address records when no MX record exists');
  ok(!(await hasMailDomain('user@example.test', {
    resolveMx: async () => [{ exchange: '.' }],
    lookup: async () => ({ address: '192.0.2.1' }),
  })), 'email domain with a null MX record is rejected');
  ok(!(await hasMailDomain('user@example.test', {
    resolveMx: async () => { throw Object.assign(new Error(), { code: 'ENODATA' }); },
    lookup: async () => { throw Object.assign(new Error(), { code: 'ENOTFOUND' }); },
  })), 'email domain is rejected when it has no mail or address records');
  let domainLookupError;
  try {
    await hasMailDomain('user@example.test', {
      resolveMx: async () => { throw Object.assign(new Error(), { code: 'EAI_AGAIN' }); },
    });
  } catch (error) {
    domainLookupError = error;
  }
  ok(domainLookupError?.status === 503, 'temporary DNS failures return a retryable service error');
  let r = await call('POST', '/auth/register', {
    body: { name: 'No mail domain', email: 'user@no-mail.invalid', password: 'secret1', role: 'student' },
  });
  ok(r.status === 400, 'registration rejects domains that cannot receive email');
  process.env.SMTP_HOST = '';
  const missingMailConfig = await call('POST', '/auth/register', {
    body: { name: 'No SMTP', email: 'no-smtp@test.example', password: 'secret1', role: 'student' },
  });
  const outsideCollege = await call('POST', '/auth/register', {
    body: { name: 'Outside College', email: 'outside@outside-college.test', password: 'secret1', role: 'student' },
  });
  const resetWithoutMailConfig = await call('POST', '/auth/password-reset/request', {
    body: { email: 'no-smtp@test.example' },
  });
  process.env.SMTP_HOST = 'test.smtp.invalid';
  ok(missingMailConfig.status === 201 && missingMailConfig.data.token, 'registration creates accounts without requiring email verification');
  ok(resetWithoutMailConfig.status === 503, 'password recovery requires configured email delivery');
  ok(outsideCollege.status === 201 && outsideCollege.data.user.college_id === null,
    'registration accepts a valid mail domain before the platform owner configures its college');
  ok((await call('GET', '/insights/me', { token: outsideCollege.data.token })).status === 200,
    'an unassigned account can sign in and use personal learning features');
  ok((await call('GET', '/classes', { token: outsideCollege.data.token })).status === 403,
    'an unassigned account cannot access college classes');
  ok((await call('POST', '/admin/application', { token: outsideCollege.data.token, body: {} })).status === 400,
    'administrator application still requires a valid uploaded ID image');
  const unassignedDoubt = await call('POST', '/doubts', {
    token: outsideCollege.data.token, body: { question: 'How do I factor x squared minus 9?' },
  });
  const unassignedProfessor = await store.createUser({
    name: 'Unassigned Professor', email: 'unassigned@unconfigured.test',
    password_hash: await bcrypt.hash('secret1', 10), role: 'professor', verified: true,
  });
  const unassignedProfessorToken = signToken(unassignedProfessor);
  ok(unassignedDoubt.status === 201 &&
    (await call('GET', `/doubts/${unassignedDoubt.data.doubt.id}`, { token: unassignedProfessorToken })).status === 403 &&
    (await call('GET', '/doubts/inbox', { token: unassignedProfessorToken })).status === 403,
  'unassigned professors cannot read unassigned students’ private doubts');
  await call('DELETE', '/profile/account', { token: missingMailConfig.data.token, body: { password: 'secret1' } });
  r = await call('POST', '/auth/register', { body: { name: 'Anil', email: 'Anil@Test.com', password: 'secret1', role: 'student', language: 'te' } });
  const anilToken = r.data.token; const anil = r.data.user;
  ok(r.status === 201 && anilToken && anil.invite_code?.length === 6, 'student registers and gets a token and an invite code');
  ok(!('password_hash' in anil), 'password hash is never sent to the browser');
  ok((await call('POST', '/auth/register', { body: { name: 'X', email: 'anil@test.com', password: 'secret1' } })).status === 409, 'duplicate email rejected (case-insensitive)');
  ok((await call('POST', '/auth/register', { body: { name: 'X', email: 'x@test.com', password: '123' } })).status === 400, 'short password rejected');
  ok((await call('POST', '/auth/register', { body: { name: 'X', email: 'x@test.com', password: 'secret1', role: 'admin' } })).status === 400, 'cannot register as admin');
  for (const language of ['kn', 'ml', 'bn', 'mr', 'gu', 'pa', 'or']) {
    const created = await registerAccount({ name: `Language ${language}`, email: `${language}@test.example`, password: 'secret1', role: 'student', language });
    ok(created.status === 201 && created.data.user.language === language, `registration preserves ${language} language preference`);
  }
  for (const email of ['not-an-email', 'student@localhost', 'first..last@example.com', 'student@-example.com']) {
    ok((await call('POST', '/auth/register', { body: { name: 'X', email, password: 'secret1', role: 'student' } })).status === 400, `invalid email rejected: ${email}`);
  }
  ok((await call('POST', '/auth/login', { body: { email: 'anil@test.com', password: 'wrong' } })).status === 401, 'wrong password rejected');
  ok((await call('POST', '/auth/login', { body: { email: 'anil@test.com', password: 'secret1', role: 'professor' } })).status === 401, 'login rejects mismatched account role');
  ok((await call('POST', '/auth/login', { body: { email: 'anil@test.com', password: 'secret1', role: 'student' } })).status === 200, 'login accepts the matching account role');
  ok((await call('POST', '/auth/login', { body: { email: 'admin@demo.com', password: 'demo1234' } })).status === 401,
    'administrator credentials are rejected on the regular login endpoint');
  ok((await call('POST', '/auth/admin-login', { body: { email: 'admin@demo.com', password: 'demo1234' } })).status === 200,
    'administrator signs in through the separate admin endpoint');
  ok((await call('POST', '/auth/admin-login', { body: { email: 'anil@test.com', password: 'secret1' } })).status === 401,
    'regular users cannot use the administrator login endpoint');
  ok((await call('POST', '/auth/login', { body: { email: "' OR 1=1 --", password: 'x' } })).status === 401, 'SQL injection attempt is just a failed login');
  ok((await call('GET', '/auth/me', { token: anilToken })).data.user.email === 'anil@test.com', 'token works for /auth/me');
  ok((await call('GET', '/auth/me')).status === 401, 'no token = 401');
  ok((await call('GET', '/auth/me', { token: 'garbage' })).status === 401, 'fake token = 401');
  ok((await call('GET', '/insights/me', { dev: 's1' })).status === 401, 'x-user-id header is ignored unless ALLOW_DEV_HEADER=1');
  process.env.ALLOW_DEV_HEADER = '1';
  ok((await call('GET', '/insights/me', { dev: 's1' })).status === 200, 'demo header works when ALLOW_DEV_HEADER=1');
  delete process.env.ALLOW_DEV_HEADER;
  ok((await call('GET', '/admin/stats', { token: anilToken })).status === 403, 'student cannot open admin routes');

  // ---------------------------------------------------------------- professors + classes
  section('[2] Professors, classes and materials');
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  process.env.AUTO_VERIFY_PROFESSORS = '1';
  try {
    r = await registerAccount({ name: 'Dr. New', email: 'new.prof@test.com', password: 'secret1', role: 'professor', language: 'en' });
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    delete process.env.AUTO_VERIFY_PROFESSORS;
  }
  const newProf = r.data.user;
  const pendingProfToken = r.data.token;
  ok(r.status === 201 && pendingProfToken && newProf.verified === false, 'new professor registration waits for administrator approval');
  const pendingLogin = await call('POST', '/auth/login', { body: { email: 'new.prof@test.com', password: 'secret1', role: 'professor' } });
  ok(pendingLogin.status === 200 && pendingLogin.data.token, 'pending professor can access account settings');
  ok((await call('GET', '/classes', { token: pendingProfToken })).status === 403, 'unverified professor session cannot use privileged routes');
  ok((await call('GET', '/auth/me', { token: signToken(newProf) })).status === 200, 'pending professor session remains valid for account deletion');
  const adminToken = await loginAdmin('admin@demo.com');
  const configuredCollege = await call('POST', '/admin/colleges', {
    token: adminToken, body: { name: 'Outside College', email_domain: 'outside-college.test' },
  });
  const refreshedUnassignedAccount = await call('GET', '/auth/me', { token: outsideCollege.data.token });
  ok(configuredCollege.status === 201 && refreshedUnassignedAccount.data.user.college_id === configuredCollege.data.college.id,
    'adding a college domain automatically assigns existing unassigned users');
  ok((await call('GET', '/classes', { token: outsideCollege.data.token })).status === 200,
    'college-specific access becomes available after automatic association');
  const allUsers = await call('GET', '/admin/users', { token: adminToken });
  ok(allUsers.status === 200 && allUsers.data.users.some((user) => user.id === anil.id) &&
    allUsers.data.users.every((user) => !('password_hash' in user)), 'administrator can view all accounts without password hashes');
  ok((await call('GET', '/admin/users', { token: anilToken })).status === 403, 'non-admin cannot view user management');
  const adminUser = await store.getUserByEmail('admin@demo.com');
  ok((await call('PUT', `/admin/users/${adminUser.id}/status`, { token: adminToken, body: { active: false } })).status === 409,
    'administrator cannot suspend their own account');
  r = await call('PUT', `/admin/users/${anil.id}/status`, { token: adminToken, body: { active: false } });
  ok(r.status === 200 && r.data.user.active === false, 'administrator can suspend a user');
  ok((await call('GET', '/auth/me', { token: anilToken })).status === 401 &&
    (await call('POST', '/auth/login', { body: { email: anil.email, password: 'secret1' } })).status === 401,
  'suspension immediately blocks existing sessions and new logins');
  r = await call('PUT', `/admin/users/${anil.id}/status`, { token: adminToken, body: { active: true } });
  ok(r.status === 200 && r.data.user.active && (await call('GET', '/auth/me', { token: anilToken })).status === 200,
    'administrator can reactivate an account and restore access');
  ok((await call('GET', '/profile/communications', { token: anilToken })).status === 404, 'WhatsApp account settings have been removed');
  ok((await call('GET', '/admin/professors?status=pending', { token: adminToken })).data.professors.some((p) => p.id === newProf.id), 'admin sees the pending professor');
  ok((await call('POST', `/admin/professors/${newProf.id}/verify`, { token: adminToken })).status === 200, 'admin verifies the professor');
  const newProfToken = await login('new.prof@test.com', 'secret1');
  ok(newProfToken, 'verified professor can sign in');
  r = await call('POST', '/classes', { token: newProfToken, body: { title: 'Physics 11', subject: 'Physics' } });
  const physics = r.data.class;
  ok(r.status === 201 && physics.join_code.length === 6, 'verified professor creates a class with a join code');
  const otherCollegeStudent = await registerAccount({
    name: 'Other College Student', email: 'other-student@college-two.test', password: 'secret1', role: 'student',
  });
  ok((await call('POST', '/classes/join', {
    token: otherCollegeStudent.data.token, body: { code: physics.join_code },
  })).status === 404, 'students cannot join classes from another college');
  ok((await call('PUT', '/profile', { token: newProfToken, body: { subjects: ['Chemistry'], languages: ['en', 'hi'] } })).data.user.subjects[0] === 'Chemistry', 'professor sets teaching subjects');

  const ravi = await login('student@demo.com');
  r = await call('POST', '/classes/join', { token: anilToken, body: { code: physics.join_code.toLowerCase() } });
  ok(r.status === 201, 'student joins with the code (case-insensitive)');
  ok((await call('POST', '/classes/join', { token: anilToken, body: { code: physics.join_code } })).data.already_joined === true, 'joining twice is harmless');
  ok((await call('POST', '/classes/join', { token: anilToken, body: { code: 'NOPE00' } })).status === 404, 'wrong code = 404');
  ok((await call('POST', `/classes/${physics.id}/materials`, { token: newProfToken, body: { title: 'Kinematics notes', type: 'pdf', url: 'https://example.com/k.pdf' } })).status === 201, 'professor adds a material');
  ok((await call('POST', `/classes/${physics.id}/materials`, { token: newProfToken, body: { title: 'Bad', type: 'pdf', url: 'javascript:alert(1)' } })).status === 400, 'unsafe URL rejected');
  ok((await call('POST', `/classes/${physics.id}/materials`, { token: anilToken, body: { title: 'x', type: 'note', url: 'https://x.com' } })).status === 403, 'student cannot add materials');
  r = await call('GET', `/classes/${physics.id}`, { token: anilToken });
  ok(r.data.materials.length === 1 && !r.data.students, 'student sees materials but not the student list');
  ok((await call('GET', '/notifications', { token: anilToken })).data.notifications.some((n) => n.type === 'new_material'), 'student was notified about the new material');
  r = await call('POST', `/classes/${physics.id}/rules`, { token: newProfToken, body: { title: 'Respectful discussion', details: 'Listen while others speak.' } });
  const rule = r.data.rule;
  ok(r.status === 201, 'professor sets a classroom rule');
  ok((await call('GET', `/classes/${physics.id}/rules`, { token: anilToken })).data.rules[0].acknowledged === false, 'student sees rule and acknowledgement state');
  ok((await call('POST', `/class-rules/${rule.id}/acknowledge`, { token: ravi })).status === 403, 'student outside class cannot acknowledge its rule');
  ok((await call('POST', `/class-rules/${rule.id}/acknowledge`, { token: anilToken })).data.acknowledged, 'enrolled student acknowledges the rule');
  ok((await call('GET', `/classes/${physics.id}/rules`, { token: anilToken })).data.rules[0].acknowledged, 'acknowledgement state is saved');
  ok((await call('GET', `/classes/${physics.id}/rules`, { token: newProfToken })).data.rules[0].acknowledgement_count === 1, 'professor can see how many enrolled students acknowledged the rule');
  const dueAt = '2030-01-10T12:00:00.000Z';
  r = await call('POST', `/classes/${physics.id}/assignments`, { token: newProfToken, body: { title: 'Motion worksheet', instructions: 'Explain your calculations.', due_at: dueAt } });
  const assignment = r.data.assignment;
  ok(r.status === 201, 'professor creates an assignment with a due date');
  ok((await call('POST', `/assignments/${assignment.id}/submissions`, { token: ravi, body: { response: 'Not enrolled' } })).status === 403, 'student outside class cannot submit');
  r = await call('POST', `/assignments/${assignment.id}/submissions`, { token: anilToken, body: { response: 'Here are my calculations.' } });
  ok(r.status === 201 && !r.data.late, 'enrolled student submits assignment');
  ok((await call('GET', `/assignments/${assignment.id}/submissions`, { token: await login('professor@demo.com') })).status === 403, 'another professor cannot read submissions');
  ok((await call('GET', `/assignments/${assignment.id}/submissions`, { token: newProfToken })).data.submissions[0].student_id === anil.id, 'class professor reviews student submission');
  r = await call('PUT', `/assignments/${assignment.id}/submissions/${anil.id}`, { token: newProfToken, body: { grade: 92, feedback: 'Clear work.' } });
  ok(r.status === 200 && r.data.submission.grade === 92, 'professor grades submission');
  ok((await call('GET', `/classes/${physics.id}/assignments`, { token: anilToken })).data.assignments[0].feedback === 'Clear work.', 'student sees grade and feedback');
  ok((await call('PUT', `/assignments/${assignment.id}/submissions/${anil.id}`, { token: newProfToken, body: { grade: 101 } })).status === 400, 'invalid grade rejected');
  ok((await call('PUT', `/classes/${physics.id}/attendance/${anil.id}`, { token: newProfToken, body: { date: '2030-01-10', status: 'present' } })).status === 200, 'professor records manual attendance');
  ok((await call('GET', `/classes/${physics.id}/attendance?date=2030-01-10`, { token: anilToken })).data.attendance[0].status === 'present', 'student sees their own attendance record');
  ok((await call('GET', `/classes/${physics.id}/attendance?date=2030-01-10`, { token: ravi })).status === 403, 'student outside class cannot view attendance');
  ok((await call('PUT', `/classes/${physics.id}/attendance/${anil.id}`, { token: newProfToken, body: { date: '2030-02-30', status: 'present' } })).status === 400, 'invalid attendance date rejected');
  ok((await call('GET', '/admin/cohorts', { token: anilToken })).status === 403, 'students cannot manage college cohorts');
  r = await call('POST', '/admin/cohorts', { token: adminToken, body: { name: 'Science 2026', department: 'Science', academic_year: '2026-27' } });
  const cohort = r.data.cohort;
  ok(r.status === 201, 'administrator creates a separate college cohort');
  ok((await call('POST', `/admin/cohorts/${cohort.id}/students/${anil.id}`, { token: adminToken })).data.added, 'administrator assigns a student to the cohort');
  ok((await call('POST', `/admin/cohorts/${cohort.id}/students/${anil.id}`, { token: adminToken })).data.added === false, 'duplicate cohort membership is harmless');
  ok((await call('POST', `/admin/cohorts/${cohort.id}/students/${newProf.id}`, { token: adminToken })).status === 404, 'only student accounts can be assigned to cohorts');
  r = await call('POST', `/admin/cohorts/${cohort.id}/announcements`, { token: adminToken, body: { title: 'Exam update', message: 'The exam schedule is available.' } });
  ok(r.status === 201 && r.data.notified === 1 && !('whatsapp' in r.data), 'cohort announcements are delivered only through EduConnect');
  ok((await call('GET', '/notifications', { token: anilToken })).data.notifications.some((note) => note.type === 'cohort_announcement'), 'cohort member receives the in-app announcement');
  ok((await call('GET', '/admin/outbox', { token: adminToken })).data.messages.every((message) => message.channel !== 'whatsapp'), 'outbox no longer records WhatsApp messages');
  r = await call('POST', '/admin/fees', { token: adminToken, body: { student_id: anil.id, description: 'Semester fee', amount: '1250.50', due_date: '2020-01-01' } });
  const fee = r.data.fee;
  ok(r.status === 201 && fee.amount_paise === 125050, 'administrator records student fee dues in paise');
  ok((await call('POST', '/admin/fees', { token: anilToken, body: { student_id: anil.id, description: 'Unauthorized', amount: '10', due_date: '2026-01-01' } })).status === 403, 'students cannot create or edit fee records');
  ok((await call('POST', '/admin/fees', { token: adminToken, body: { student_id: anil.id, description: 'Invalid', amount: '0.001', due_date: '2026-02-30' } })).status === 400, 'invalid fee amount and date are rejected');
  ok((await call('GET', '/fees/mine', { token: anilToken })).data.fees[0].id === fee.id, 'student sees their own fee record');
  ok((await call('GET', '/admin/professor-analytics', { token: adminToken })).data.professors.some((item) => item.id === newProf.id && item.attendance_records === 1 && item.resources_shared === 1), 'administrator reviews transparent professor activity and class metrics');
  ok((await call('GET', '/admin/professor-analytics', { token: anilToken })).status === 403, 'professor analytics are restricted to administrators');
  r = await call('POST', '/safety-reports', { token: anilToken, body: { class_id: physics.id, category: 'bullying', details: 'A classmate repeatedly targets me after lessons.' } });
  const classSafetyReport = r.data.report;
  ok(r.status === 201 && !('reporter_id' in classSafetyReport), 'student submits a safety report without exposing account identity');
  ok((await call('POST', '/safety-reports', { token: ravi, body: { class_id: physics.id, category: 'other', details: 'I am not enrolled here.' } })).status === 403, 'student cannot report against a class they do not belong to');
  ok((await call('GET', '/safety-reports/mine', { token: anilToken })).data.reports[0].id === classSafetyReport.id, 'student can view their own report');
  r = await call('GET', '/safety-reports/inbox', { token: newProfToken });
  ok(r.data.reports.some((report) => report.id === classSafetyReport.id) && !('reporter_id' in r.data.reports[0]), 'class professor can review report without student identity');
  ok((await call('GET', '/safety-reports/inbox', { token: await login('professor@demo.com') })).data.reports.length === 0, 'unrelated professor cannot review the report');
  ok((await call('PUT', `/safety-reports/${classSafetyReport.id}/status`, { token: anilToken, body: { status: 'resolved' } })).status === 403, 'student cannot set their own report status');
  ok((await call('PUT', `/safety-reports/${classSafetyReport.id}/status`, { token: newProfToken, body: { status: 'in_review' } })).status === 200, 'assigned professor updates report review status');
  ok((await call('GET', '/safety-reports/mine', { token: anilToken })).data.reports[0].status === 'in_review', 'student sees report status update');
  ok((await call('POST', '/safety-reports', { token: anilToken, body: { category: 'other', details: 'A concern that should only go to administration.' } })).status === 201, 'student may submit a report to administrators without a class');
  ok((await call('GET', '/safety-reports/inbox', { token: newProfToken })).data.reports.every((report) => report.class_id === physics.id), 'class professor cannot see administrator-only reports');
  ok((await call('GET', '/safety-reports/inbox', { token: adminToken })).data.reports.some((report) => report.reporter_name === 'Anil'), 'administrator can see report identity for follow-up');
  ok((await call('GET', `/classes/${physics.id}`, { token: await login('professor@demo.com') })).status === 403, "another professor cannot open someone else's class");
  ok((await call('GET', '/classes', { token: anilToken })).data.classes.length === 1, 'student sees joined classes');
  const profToken = await login('professor@demo.com');
  r = await call('GET', '/classes', { token: profToken });
  const math = r.data.classes.find((c) => c.join_code === 'MATH10');
  ok(math && math.student_count === 2, 'seeded Maths class has 2 students');
  r = await call('GET', `/classes/${math.id}/analytics`, { token: profToken });
  const ravi_row = r.data.students.find((s) => s.name === 'Ravi');
  ok(ravi_row?.struggling === true && ravi_row.weakest_topic === 'Factorisation', 'class analytics flags the struggling student and weakest topic');

  // ---------------------------------------------------------------- parent privacy
  section('[3] Parent linking and privacy');
  r = await registerAccount({ name: 'Anil Dad', email: 'dad@test.com', password: 'secret1', role: 'parent', language: 'hi' });
  const dadToken = r.data.token;
  ok((await call('GET', '/classes', { token: dadToken })).status === 403, 'parent cannot use student/professor class routes');
  ok((await call('GET', `/classes/${physics.id}/rules`, { token: dadToken })).status === 403, 'parent cannot read classroom rules');
  ok((await call('GET', `/classes/${physics.id}/attendance?date=2030-01-10`, { token: dadToken })).status === 403, 'parent cannot read attendance, even with a student account link pending');
  ok((await call('GET', `/assignments/${assignment.id}/submissions`, { token: dadToken })).status === 403, 'parent cannot read assignment submissions');
  ok((await call('GET', '/safety-reports/mine', { token: dadToken })).status === 403, 'parent cannot read a student safety-report history');
  ok((await call('GET', '/safety-reports/inbox', { token: dadToken })).status === 403, 'parent cannot review safety reports');
  ok((await call('POST', '/quizzes/generate', { token: dadToken, body: { topic: 'Algebra' } })).status === 403, 'parent cannot generate student/professor quizzes');
  ok((await call('POST', '/parent/link', { token: dadToken, body: { identifier: 'ZZZZZZ' } })).status === 404, 'unknown invite code = 404');
  ok((await call('POST', '/parent/link', { token: dadToken, body: { identifier: otherCollegeStudent.data.user.invite_code } })).status === 404,
    'parents cannot link students from another college');
  ok((await call('GET', `/parent/children/${anil.id}/fees`, { token: dadToken })).status === 403, 'parent cannot view fees before student approves the link');
  ok((await call('POST', '/parent/link', { token: dadToken, body: { identifier: anil.invite_code } })).data.status === 'pending', 'parent links using the invite code -> pending');
  ok((await call('GET', '/parent/children', { token: dadToken })).data.children.length === 0, 'pending link shows no children');
  ok((await call('GET', `/parent/children/${anil.id}/overview`, { token: dadToken })).status === 403, 'parent cannot see the child before approval');
  ok((await call('GET', `/students/${anil.id}/progress`, { token: dadToken })).status === 403, 'progress endpoint also blocked before approval');
  r = await call('GET', '/links/pending', { token: anilToken });
  ok(r.data.requests.length === 1 && r.data.requests[0].parent_name === 'Anil Dad', 'student sees the parent request');
  ok((await call('GET', '/notifications', { token: anilToken })).data.notifications.some((n) => n.type === 'link_request'), 'student was notified of the request');
  ok((await call('PUT', `/links/${r.data.requests[0].id}/approve`, { token: await login('student2@demo.com') })).status === 404, "another student cannot approve someone else's request");
  ok((await call('PUT', `/links/${r.data.requests[0].id}/approve`, { token: anilToken })).data.status === 'approved', 'student approves');
  const anilDadLinkId = r.data.requests[0].id;
  ok((await call('GET', '/parent/children', { token: dadToken })).data.children[0]?.name === 'Anil', 'approved child now appears');
  ok((await call('GET', '/parent/children', { token: dadToken })).data.children.some((child) => child.id === anil.id), 'approved parent and student connect inside EduConnect');
  r = await call('GET', `/parent/children/${anil.id}/fees`, { token: dadToken });
  ok(r.status === 200 && r.data.shared === false && r.data.fees.length === 0, 'approved parent link alone does not grant fee access');
  ok((await call('GET', '/profile/parent-sharing', { token: dadToken })).status === 403, 'only students manage their parent access preferences');
  r = await call('PUT', `/links/${anilDadLinkId}/sharing`, {
    token: anilToken, body: { fees_enabled: true, fee_portal_access_enabled: true },
  });
  ok(r.status === 200 && r.data.fees_enabled && r.data.fee_portal_access_enabled, 'student grants internal parent fee reminder and portal access');
  ok((await call('GET', '/profile/parent-sharing', { token: anilToken })).data.parent_links[0].fees_enabled, 'student can review approved parent access settings internally');
  ok((await call('PUT', `/links/${anilDadLinkId}/messaging`, { token: anilToken, body: {} })).status === 404, 'old WhatsApp parent messaging endpoint is removed');
  ok((await call('GET', `/parent/children/${anil.id}/fees`, { token: dadToken })).data.fees[0].id === fee.id, 'approved parent sees only the student’s fee record');
  r = await call('POST', '/admin/run/fee-reminders', { token: adminToken });
  ok(r.status === 200 && r.data.reminders === 1, 'weekly fee reminder is created for unpaid dues');
  ok((await call('GET', '/notifications', { token: dadToken })).data.notifications.some((note) => note.type === 'fee_reminder'), 'parent with student permission receives an in-app fee reminder');
  ok((await call('GET', '/notifications', { token: anilToken })).data.notifications.some((note) => note.type === 'fee_reminder'), 'student receives their fee reminder');
  r = await call('PUT', `/admin/fees/${fee.id}/receive`, { token: adminToken, body: { receipt_number: 'RC-2026-001', received_date: '2026-12-11' } });
  ok(r.status === 200 && r.data.fee.status === 'paid' && r.data.fee.receipt_number === 'RC-2026-001', 'administrator records payment receipt');
  ok((await call('GET', '/fees/mine', { token: anilToken })).data.fees[0].status === 'paid', 'student sees their paid status and receipt');
  ok((await call('GET', `/parent/children/${anil.id}/fees`, { token: dadToken })).data.fees[0].receipt_number === 'RC-2026-001', 'authorized parent sees the receipt');
  ok((await call('PUT', `/admin/fees/${fee.id}/receive`, { token: adminToken, body: { receipt_number: 'RC-DUPLICATE' } })).status === 409, 'a received fee cannot be receipted twice');
  ok((await call('GET', `/classes/${physics.id}/attendance?date=2030-01-10`, { token: dadToken })).status === 403, 'approved parent link still does not expose attendance records');
  ok((await call('GET', '/safety-reports/mine', { token: dadToken })).status === 403, 'approved parent link still does not expose private safety reports');
  r = await call('GET', `/parent/children/${anil.id}/overview`, { token: dadToken });
  ok(r.status === 200 && r.data.report.includes('hi') && 'weak_areas' in r.data, 'overview has insights and a report in the parent language (Hindi)');
  ok((await call('GET', `/students/${anil.id}/progress`, { token: dadToken })).status === 200, 'approved parent can read progress');

  const parent1 = await login('parent@demo.com');
  ok((await call('GET', `/parent/children/${anil.id}/overview`, { token: parent1 })).status === 403, "a different parent cannot see Anil's data");
  ok((await call('GET', '/parent/children', { token: parent1 })).data.children[0]?.name === 'Ravi', 'seeded parent sees Ravi');
  r = await call('POST', '/parent/link', { token: parent1, body: { identifier: 'student2@demo.com' } });
  const pend = (await call('GET', '/links/pending', { token: await login('student2@demo.com') })).data.requests[0];
  ok((await call('PUT', `/links/${pend.id}/reject`, { token: await login('student2@demo.com') })).data.status === 'rejected', 'student can reject a request');
  ok((await call('GET', '/parent/children/s2/overview', { token: parent1 })).status === 403, 'rejected link gives no access');
  ok((await call('GET', '/students/s1/progress', { token: profToken })).status === 200, 'professor sees progress of own class student');
  ok((await call('GET', `/students/${anil.id}/progress`, { token: profToken })).status === 403, 'professor cannot see a student outside their classes');

  // ---------------------------------------------------------------- AI flows on the real database
  section('[4] AI flows stored in the database');
  const raviToken = ravi;
  r = await call('POST', '/doubts', { token: raviToken, body: { question: 'Solve 2x+3=11', language: 'te' } });
  const doubt = r.data.doubt;
  ok(r.status === 201 && doubt.status === 'ai', 'student asks a doubt, AI answers');
  ok((await call('POST', `/doubts/${doubt.id}/escalate`, { token: raviToken })).data.doubt.professor_id === 'p1', 'Ask Professor routes to the Maths professor');
  r = await call('POST', '/doubts', { token: raviToken, body: { question: 'please escalate this' } });
  ok(r.data.doubt.status === 'escalated' && r.data.doubt.escalated_reason === 'low_confidence', 'low-confidence doubt auto-escalates');
  ok((await call('GET', '/doubts/inbox', { token: profToken })).data.doubts.length === 2, 'professor inbox has 2 doubts');
  ok((await call('GET', '/notifications', { token: profToken })).data.unread >= 2, 'professor was notified');
  ok((await call('POST', `/doubts/${doubt.id}/reply`, { token: raviToken, body: { message: 'hi' } })).status === 403, 'student cannot reply as professor');
  ok((await call('GET', `/doubts/${doubt.id}`, { token: anilToken })).status === 403, "a student cannot open another student's doubt");
  r = await call('POST', `/doubts/${doubt.id}/reply`, { token: profToken, body: { message: 'Subtract 3 first.' } });
  ok(r.data.doubt.status === 'resolved', 'professor replies, doubt resolved');
  r = await call('GET', `/doubts/${doubt.id}`, { token: raviToken });
  ok(r.data.replies.length === 1 && r.data.replies[0].sender_name === 'Dr. Lakshmi', 'student sees the reply with the professor name');
  r = await call('GET', '/notifications', { token: raviToken });
  ok(r.data.notifications.some((n) => n.type === 'doubt_reply') && r.data.unread > 0, 'student was notified of the reply');
  await call('POST', '/notifications/read', { token: raviToken });
  ok((await call('GET', '/notifications', { token: raviToken })).data.unread === 0, 'mark all read clears the unread count');

  r = await call('POST', '/quizzes/generate', { token: raviToken, body: { topic: 'Factorisation', numQuestions: 4, language: 'gu' } });
  const quiz = r.data.quiz;
  ok(quiz.questions.length === 4 && quiz.questions[0].correct_index === undefined, 'quiz saved, answers hidden from students');
  ok(quiz.language === 'gu', 'quiz language preference is preserved');
  const before = (await call('GET', '/insights/me', { token: raviToken })).data.progress.quizzes_taken;
  ok((await call('POST', `/quizzes/${quiz.id}/attempt`, { token: raviToken, body: { answers: [3, 2, 1, 0] } })).data.total === 4, 'quiz graded');
  ok((await call('GET', '/insights/me', { token: raviToken })).data.progress.quizzes_taken === before + 1, 'insights read the new attempt from the database');
  const maxQuiz = await call('POST', '/quizzes/generate', { token: raviToken, body: { topic: 'Algebra', numQuestions: 100 } });
  ok(maxQuiz.status === 201 && maxQuiz.data.quiz.questions.length === 100, 'quiz generation honors the 100-question maximum');
  for (const numQuestions of [0, 1.5, 101]) {
    ok((await call('POST', '/quizzes/generate', { token: raviToken, body: { topic: 'Algebra', numQuestions } })).status === 400, `invalid quiz count rejected: ${numQuestions}`);
  }
  r = await call('POST', '/planner/generate', { token: raviToken, body: { subjects: [{ name: 'Maths', examDate: '2030-01-10' }], dailyHours: 3, language: 'en' } });
  ok(r.data.plan.days.length === 7 && (await call('GET', '/planner/me', { token: raviToken })).data.plan.days.length === 7, 'study plan saved and reloaded');

  // ---------------------------------------------------------------- automation
  process.env.SMTP_HOST = '';
  section('[5] Automation: weekly reports and alerts');
  ok((await call('POST', '/admin/run/weekly-reports', { token: raviToken })).status === 403, 'students cannot trigger automation');
  r = await call('POST', '/admin/run/weekly-reports', { token: adminToken });
  ok(r.data.sent === 2 && r.data.reports.some((x) => x.student === 'Ravi' && x.language === 'te'), 'weekly report sent for every approved link (Telugu for Suresh)');
  r = await call('GET', '/admin/outbox', { token: adminToken });
  ok(r.data.messages.some((m) => m.channel === 'email' && m.recipient === 'parent@demo.com' && m.subject.includes('Ravi')), 'email recorded in the outbox');
  ok((await call('GET', '/notifications', { token: parent1 })).data.notifications.some((n) => n.type === 'weekly_report'), 'parent got an in-app notification');
  ok((await call('POST', '/admin/run/weekly-reports', { token: adminToken })).data.skipped === 2, 'running again the same week skips duplicate parent reports');
  ok((await call('POST', '/admin/run/weekly-reports', { token: adminToken, body: { force: true } })).data.sent === 2, 'force=true sends again on purpose');
  r = await call('POST', '/admin/run/alerts', { token: adminToken });
  ok(r.data.alerts_sent >= 2, `alerts sent for falling scores / weak topic (${r.data.alerts_sent})`);
  ok((await call('GET', '/notifications', { token: parent1 })).data.notifications.some((n) => n.type === 'alert' && n.message.includes('Ravi')), 'parent alert mentions the child');
  ok((await call('POST', '/admin/run/alerts', { token: adminToken })).data.alerts_sent === 0, 'the same alerts are not repeated');
  r = await call('GET', '/admin/stats', { token: adminToken });
  ok(r.data.users.student >= 3 && r.data.messages_sent > 0 && r.data.classes >= 2, 'admin stats look right');

  // ---------------------------------------------------------------- misc
  process.env.SMTP_HOST = 'test.smtp.invalid';
  section('[6] Robustness');
  const originalFetch = globalThis.fetch;
  let externalRequest = false;
  process.env.TWILIO_ACCOUNT_SID = 'AC123';
  process.env.TWILIO_AUTH_TOKEN = 'test-token';
  process.env.TWILIO_WHATSAPP_FROM = '+14155550000';
  process.env.TWILIO_CONTENT_SID = 'HX123';
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.twilio.com/')) externalRequest = true;
    return originalFetch(url, options);
  };
  r = await call('POST', `/admin/cohorts/${cohort.id}/announcements`, { token: adminToken, body: { title: 'Internal only', message: 'A final app notice.' } });
  ok(r.status === 201 && !externalRequest, 'legacy Twilio environment variables cannot trigger WhatsApp network requests');
  globalThis.fetch = originalFetch;
  ok((await call('PUT', `/links/${anilDadLinkId}/messaging`, { token: anilToken, body: {} })).status === 404, 'legacy WhatsApp parent-sharing route is removed');
  ok((await call('GET', '/nothing-here')).status === 404, 'unknown API route = JSON 404');
  ok((await call('POST', '/doubts', { token: raviToken, body: { image: { data: 'abc', mediaType: 'application/pdf' } } })).status === 400, 'non-image upload rejected');

  ok((await call('DELETE', '/profile/account', { token: adminToken, body: { password: 'demo1234' } })).status === 409,
    'last administrator cannot delete their own account');
  ok((await call('POST', '/auth/admin-login', { body: { email: 'admin@demo.com', password: 'demo1234' } })).status === 200,
    'last administrator remains able to sign in');

  const extraAdmin = await store.createUser({
    name: 'Extra Admin', email: 'extra-admin@test.com', role: 'admin', language: 'en', verified: true,
    password_hash: await bcrypt.hash('extra-admin-password', 10),
  });
  const extraAdminToken = await loginAdmin(extraAdmin.email, 'extra-admin-password');
  r = await call('POST', '/admin/cohorts', { token: extraAdminToken, body: { name: 'Extra Admin Cohort', department: 'Science', academic_year: '2026-27' } });
  const extraAdminCohort = r.data.cohort;
  ok((await call('DELETE', '/profile/account', { token: extraAdminToken, body: { password: 'wrong-password' } })).status === 401,
    'account deletion requires the correct password');
  ok((await call('DELETE', '/profile/account', { token: extraAdminToken, body: { password: 'extra-admin-password' } })).status === 204,
    'administrator may delete their account when another administrator remains');
  ok((await call('GET', '/admin/cohorts', { token: adminToken })).data.cohorts.some((item) => item.id === extraAdminCohort.id),
    'deleting an administrator preserves their cohorts');
  ok((await store.getCohort(extraAdminCohort.id)).created_by === null, 'preserved records no longer point to the deleted administrator');
  ok((await store.getUser(extraAdmin.id)) === null, 'deleted account is removed from the database');

  r = await registerAccount({ name: 'Delete Me', email: 'delete-me@test.com', password: 'secret1', role: 'student' });
  const disposableToken = r.data.token;
  ok((await call('DELETE', '/profile/account', { token: disposableToken, body: { password: 'secret1' } })).status === 204,
    'user can choose to permanently delete their own account');
  ok((await call('GET', '/auth/me', { token: disposableToken })).status === 401, 'deleted account session is revoked');
  ok((await call('POST', '/auth/login', { body: { email: 'delete-me@test.com', password: 'secret1' } })).status === 401,
    'deleted account can no longer sign in');
  ok((await call('DELETE', '/profile/account', { token: newProfToken, body: { password: 'secret1' } })).status === 204,
    'professor can choose to permanently delete their own account');
  ok((await call('GET', `/classes/${physics.id}`, { token: anilToken })).status === 404,
    'professor account deletion removes their classes and dependent data');
  r = await registerAccount({ name: 'Pending Professor', email: 'pending-delete@test.com', password: 'secret1', role: 'professor' });
  ok((await call('DELETE', '/profile/account', { token: r.data.token, body: { password: 'secret1' } })).status === 204,
    'pending professor can delete their own account before approval');

  r = await registerAccount({ name: 'Password Reset', email: 'password-reset@test.com', password: 'secret1', role: 'student' });
  const resetEmailCount = sentAuthCodes.length;
  const resetRequest = await call('POST', '/auth/password-reset/request', { body: { email: 'password-reset@test.com' } });
  const resetCode = lastCodeFor('password-reset@test.com');
  ok(resetRequest.status === 200 && sentAuthCodes.length === resetEmailCount + 1 && resetCode, 'password reset sends a one-time email code');
  const unknownReset = await call('POST', '/auth/password-reset/request', { body: { email: 'unknown-reset@test.com' } });
  ok(unknownReset.status === 200 && unknownReset.data.message === resetRequest.data.message &&
    sentAuthCodes.length === resetEmailCount + 1, 'password reset response does not reveal whether an email is registered');
  ok((await call('POST', '/auth/password-reset/confirm', {
    body: { email: 'password-reset@test.com', code: '000000', password: 'new-password-123' },
  })).status === 400, 'incorrect password-reset code is rejected');
  ok((await call('POST', '/auth/password-reset/confirm', {
    body: { email: 'password-reset@test.com', code: resetCode, password: 'short' },
  })).status === 400, 'password reset enforces a minimum password length');
  ok((await call('POST', '/auth/password-reset/confirm', {
    body: { email: 'password-reset@test.com', code: resetCode, password: 'new-password-123' },
  })).status === 200, 'correct reset code changes the password');
  ok((await call('POST', '/auth/login', { body: { email: 'password-reset@test.com', password: 'secret1' } })).status === 401 &&
    (await call('POST', '/auth/login', { body: { email: 'password-reset@test.com', password: 'new-password-123' } })).status === 200,
  'password reset invalidates the old password and accepts the new one');
  ok((await call('POST', '/auth/password-reset/confirm', {
    body: { email: 'password-reset@test.com', code: resetCode, password: 'new-password-456' },
  })).status === 400, 'password-reset code cannot be reused');

  const adminCandidate = await registerAccount({
    name: 'College Admin Candidate', email: 'college-admin-candidate@college-one.test', password: 'secret1', role: 'student',
  });
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=';
  const submittedApplication = await call('POST', '/admin/application', {
    token: adminCandidate.data.token, body: { id_image: png },
  });
  ok(submittedApplication.status === 201 && submittedApplication.data.application.status === 'pending',
    'college member can submit a private administrator application');
  const applicationId = submittedApplication.data.application.id;
  const pendingApplications = await call('GET', '/admin/applications', { token: adminToken });
  ok(pendingApplications.status === 200 && pendingApplications.data.applications.some((app) =>
    app.id === applicationId && app.college_name === 'Test College One'), 'platform owner sees the application and its college');
  ok((await call('GET', `/admin/applications/${applicationId}/images`, { token: adminCandidate.data.token })).status === 403,
    'college members cannot view private ID images');
  const applicationImages = await call('GET', `/admin/applications/${applicationId}/images`, { token: adminToken });
  ok(applicationImages.status === 200 && applicationImages.data.id_image === png, 'platform owner can inspect the decrypted ID image');
  ok((await call('PUT', `/admin/applications/${applicationId}`, {
    token: adminToken, body: { decision: 'approve', review_note: 'Identity reviewed' },
  })).status === 200, 'platform owner approves the college administrator after review');
  const storedApplication = await store.getAdminApplication(applicationId);
  ok(storedApplication.status === 'approved' && storedApplication.id_image_ciphertext === null,
    'ID image is deleted from storage immediately after the decision');
  ok((await call('POST', '/auth/login', {
    body: { email: adminCandidate.data.user.email, password: 'secret1' },
  })).status === 401, 'administrator credentials are not accepted on regular login');
  const collegeAdminLogin = await call('POST', '/auth/admin-login', {
    body: { email: adminCandidate.data.user.email, password: 'secret1' },
  });
  ok(collegeAdminLogin.status === 200 && collegeAdminLogin.data.user.college_id === primaryCollege.id,
    'approved administrator signs in on the separate admin page with the assigned college');
  ok((await call('GET', '/admin/users', { token: collegeAdminLogin.data.token })).data.users.every((user) =>
    user.college_id === primaryCollege.id), 'college administrator sees only their college users');
  ok((await call('GET', '/admin/stats', { token: collegeAdminLogin.data.token })).status === 403 &&
    (await call('GET', '/admin/applications', { token: collegeAdminLogin.data.token })).status === 403,
  'college administrator cannot access platform-wide data or identity applications');
  ok((await call('PUT', `/admin/users/${otherCollegeStudent.data.user.id}/status`, {
    token: collegeAdminLogin.data.token, body: { active: false },
  })).status === 404, 'college administrator cannot suspend users from another college');
  ok((await call('GET', '/admin/users', { token: adminToken })).data.users.some((user) =>
    user.id === otherCollegeStudent.data.user.id), 'platform owner can view users across colleges');

  const otherAdminCandidate = await registerAccount({
    name: 'Other College Admin', email: 'other-admin@college-two.test', password: 'secret1', role: 'professor',
  });
  const otherApplication = await call('POST', '/admin/application', {
    token: otherAdminCandidate.data.token, body: { id_image: png },
  });
  ok(otherApplication.status === 201, 'administrator application is linked to the applicant email domain’s college');
  ok((await call('PUT', `/admin/applications/${otherApplication.data.application.id}`, {
    token: adminToken, body: { decision: 'approve' },
  })).status === 200, 'platform owner can approve a college administrator for a different college');
  ok((await call('GET', '/admin/users', { token: collegeAdminLogin.data.token })).data.users.every((user) =>
    user.college_id === primaryCollege.id), 'administrator lists remain isolated after a second college is added');
  ok((await call('GET', '/admin/applications', { token: collegeAdminLogin.data.token })).status === 403,
    'college admins cannot approve other administrator applications');

  const rejectedCandidate = await registerAccount({
    name: 'Rejected Admin', email: 'rejected-admin@college-one.test', password: 'secret1', role: 'student',
  });
  const rejectedApplication = await call('POST', '/admin/application', {
    token: rejectedCandidate.data.token, body: { id_image: png },
  });
  ok((await call('PUT', `/admin/applications/${rejectedApplication.data.application.id}`, {
    token: adminToken, body: { decision: 'reject', review_note: 'Could not verify authority' },
  })).status === 200, 'platform owner can reject an unverified administrator application');
  ok((await store.getAdminApplication(rejectedApplication.data.application.id)).id_image_ciphertext === null,
    'rejected application ID image is deleted immediately');

  const unassignedAdminCandidate = await call('POST', '/auth/register', {
    body: {
      name: 'Unassigned Admin',
      email: 'new-admin@unconfigured.test',
      password: 'VerySecurePassword123',
      role: 'admin',
      college_id: primaryCollege.id,
      id_image: png,
    },
  });
  ok(unassignedAdminCandidate.status === 201 &&
      unassignedAdminCandidate.data.user.role === 'student' &&
      unassignedAdminCandidate.data.admin_application?.status === 'pending' &&
      unassignedAdminCandidate.data.admin_application?.scan_report?.requires_owner_approval === true &&
      unassignedAdminCandidate.data.admin_application?.scan_report?.checks?.college_match !== 'unassigned',
    'admin registration works without a pre-configured college domain and saves a scan report for review');
  const unassignedAppId = unassignedAdminCandidate.data.admin_application.id;
  ok((await call('PUT', `/admin/applications/${unassignedAppId}`, {
    token: adminToken, body: { decision: 'approve' },
  })).status === 400, 'approving an unassigned admin application requires choosing a college');
  ok((await call('PUT', `/admin/applications/${unassignedAppId}`, {
    token: adminToken, body: { decision: 'approve', college_id: primaryCollege.id },
  })).status === 200, 'platform owner can approve an unassigned admin application by assigning a college');

  const publicColleges = await call('GET', '/colleges');
  ok(publicColleges.status === 200 && publicColleges.data.colleges.some((c) => c.id === primaryCollege.id),
    'public /colleges endpoint lists active colleges for login selection');
  ok((await call('POST', '/auth/login', {
    body: { email: 'anil@test.com', password: 'secret1', college_id: primaryCollege.id },
  })).status === 200, 'login accepts matching selected college');
  ok((await call('POST', '/auth/login', {
    body: { email: 'anil@test.com', password: 'secret1', college_id: otherCollege.id },
  })).status === 401, 'login rejects mismatched selected college');
  ok((await call('POST', '/auth/admin-login', {
    body: { email: adminCandidate.data.user.email, password: 'secret1', college_id: otherCollege.id },
  })).status === 401, 'college admin login rejects mismatched selected college');
  ok((await call('POST', '/auth/admin-login', {
    body: { email: adminCandidate.data.user.email, password: 'secret1', college_id: primaryCollege.id },
  })).status === 200, 'college admin login accepts matching selected college');
  ok((await call('POST', '/auth/admin-login', {
    body: { email: 'admin@demo.com', password: 'demo1234', college_id: primaryCollege.id },
  })).status === 200, 'platform owner can still sign in regardless of selected college');

  ok((await call('GET', '/admin/student-reports', { token: anilToken })).status === 403,
    'students cannot access administrator student reports');
  const collegeStudentReports = await call('GET', '/admin/student-reports', { token: collegeAdminLogin.data.token });
  ok(collegeStudentReports.status === 200 &&
      collegeStudentReports.data.students.every((student) => student.college_id === primaryCollege.id),
    'college administrator sees only student reports for their own college');
  const allStudentReports = await call('GET', '/admin/student-reports', { token: adminToken });
  ok(allStudentReports.status === 200 &&
      allStudentReports.data.students.some((student) => student.id === otherCollegeStudent.data.user.id),
    'platform administrator sees student reports across all colleges');
  const pendingAdminAppCandidate = await call('POST', '/auth/register', {
    body: {
      name: 'Pending Admin User',
      email: 'pending-admin-check@unconfigured.test',
      password: 'VerySecurePassword123',
      role: 'admin',
      id_image: png,
    },
  });
  const pendingAdminLogin = await call('POST', '/auth/login', {
    body: { email: 'pending-admin-check@unconfigured.test', password: 'VerySecurePassword123' },
  });
  ok(pendingAdminAppCandidate.status === 201 &&
      pendingAdminLogin.status === 200 &&
      pendingAdminLogin.data.admin_application_status === 'pending',
    'pending administrator applicant receives pending status on login so UI keeps them off the student dashboard');

  const accountToDelete = await registerAccount({
    name: 'Managed Student', email: 'managed-student@college-one.test', password: 'secret1', role: 'student',
  });
  ok((await call('DELETE', `/admin/users/${accountToDelete.data.user.id}`, { token: collegeAdminLogin.data.token })).status === 204 &&
    (await call('GET', '/auth/me', { token: accountToDelete.data.token })).status === 401,
  'college administrator can delete a member from their own college and revoke sessions');

  // ---------------------------------------------------------------- career guides
  section('[Career Guides] Catalog and AI roadmap');
  const unassignedCareerStudent = await registerAccount({
    name: 'Career Explorer', email: 'explorer@unconfigured.test', password: 'secret1', role: 'student',
  });
  const careerToken = unassignedCareerStudent.data.token;
  const guidesRes = await call('GET', '/careers/guides', { token: careerToken });
  ok(guidesRes.status === 200 && guidesRes.data.guides.length >= 12 && guidesRes.data.streams.length > 0,
    'unassigned student can browse the career guides catalog');
  const filteredGuides = await call('GET', '/careers/guides?stream=healthcare&q=NEET', { token: careerToken });
  ok(filteredGuides.status === 200 && filteredGuides.data.guides.some((g) => g.id === 'medicine-healthcare'),
    'career guides support stream and keyword filtering');
  ok((await call('GET', '/careers/guides/nonexistent-career', { token: careerToken })).status === 404,
    'unknown career guide returns 404');
  ok((await call('GET', '/careers/guides')).status === 401,
    'career guides require authentication');
  ok((await call('POST', '/careers/roadmap', { token: careerToken, body: { currentStage: 'invalid', stream: 'MPC', interests: 'math' } })).status === 400,
    'invalid career stage is rejected');
  const roadmapCreated = await call('POST', '/careers/roadmap', {
    token: careerToken,
    body: { currentStage: 'after_12', stream: 'MPC with Computer Science', interests: 'building apps and solving puzzles', targetCareer: 'Software & AI Engineering', language: 'en' },
  });
  ok(roadmapCreated.status === 201 && roadmapCreated.data.roadmap.phases.length === 4,
    'AI career roadmap is generated and saved for the student');
  const roadmapLoaded = await call('GET', '/careers/roadmap/me', { token: careerToken });
  ok(roadmapLoaded.status === 200 && roadmapLoaded.data.roadmap.target_career === 'Software & AI Engineering',
    'saved AI career roadmap can be fetched again');

  // ---------------------------------------------------------------- college placement status (professors only)
  section('[Placements] Professor-only college placement status');
  const plStudent = await registerAccount({
    name: 'Placement Student', email: 'pl-student@college-one.test', password: 'secret1', role: 'student',
  });
  const plParent = await registerAccount({
    name: 'Placement Parent', email: 'pl-parent@college-one.test', password: 'secret1', role: 'parent',
  });
  const plPendingProf = await registerAccount({
    name: 'Pending Placement Prof', email: 'pl-pending@college-one.test', password: 'secret1', role: 'professor',
  });
  const plUnassignedProf = await registerAccount({
    name: 'Unassigned Placement Prof', email: 'pl-unassigned@unconfigured.test', password: 'secret1', role: 'professor',
  });
  await store.updateUser(plUnassignedProf.data.user.id, { verified: true });
  const plProfOneReg = await registerAccount({
    name: 'Placement Prof One', email: 'pl-prof1@college-one.test', password: 'secret1', role: 'professor',
  });
  await store.updateUser(plProfOneReg.data.user.id, { verified: true });
  const plProfOneToken = plProfOneReg.data.token;

  const plProfTwoReg = await registerAccount({
    name: 'Placement Prof Two', email: 'pl-prof2@college-two.test', password: 'secret1', role: 'professor',
  });
  await store.updateUser(plProfTwoReg.data.user.id, { verified: true });
  const plProfTwoToken = plProfTwoReg.data.token;

  const plOtherStudent = await registerAccount({
    name: 'Other College Placement Student', email: 'pl-other-student@college-two.test', password: 'secret1', role: 'student',
  });

  ok((await call('GET', '/placements')).status === 401, 'placements require authentication');
  ok((await call('GET', '/placements', { token: plStudent.data.token })).status === 403, 'student cannot view college placements');
  ok((await call('POST', '/placements', {
    token: plStudent.data.token,
    body: { student_name: 'Nope', department: 'CSE', graduation_year: '2026', status: 'placed' },
  })).status === 403, 'student cannot create placement records');
  ok((await call('GET', '/placements', { token: plParent.data.token })).status === 403, 'parent cannot view college placements');
  ok((await call('GET', '/placements', { token: adminToken })).status === 403, 'admin cannot access professor-only placements');
  ok((await call('GET', '/placements', { token: plPendingProf.data.token })).status === 403, 'unverified professor cannot access placements');
  ok((await call('GET', '/placements', { token: plUnassignedProf.data.token })).status === 403, 'unassigned professor cannot access placements');

  ok((await call('POST', '/placements', {
    token: plProfOneToken,
    body: { student_id: plOtherStudent.data.user.id, department: 'CSE', graduation_year: '2026', status: 'placed' },
  })).status === 400, 'professor cannot link a student from another college');
  ok((await call('POST', '/placements', {
    token: plProfOneToken,
    body: { student_name: 'Bad Status', department: 'CSE', graduation_year: '2026', status: 'unknown' },
  })).status === 400, 'invalid placement status is rejected');
  ok((await call('POST', '/placements', {
    token: plProfOneToken,
    body: { student_name: 'Bad Package', department: 'CSE', graduation_year: '2026', status: 'placed', package_lpa: -2 },
  })).status === 400, 'negative salary package is rejected');

  const rec1 = await call('POST', '/placements', {
    token: plProfOneToken,
    body: {
      student_id: plStudent.data.user.id,
      department: 'CSE',
      graduation_year: '2026',
      status: 'placed',
      company: 'Zoho',
      role_title: 'Software Engineer',
      package_lpa: 10,
      placed_date: '2026-12-01',
    },
  });
  ok(rec1.status === 201 && rec1.data.record.student_name === 'Placement Student',
    'verified professor can create a placement record linked to a college student');

  await call('POST', '/placements', {
    token: plProfOneToken,
    body: { student_name: 'Kiran Rao', department: 'ECE', graduation_year: '2026', status: 'interviewing', company: 'Infosys' },
  });
  await call('POST', '/placements', {
    token: plProfOneToken,
    body: { student_name: 'Meera Nair', department: 'CSE', graduation_year: '2026', status: 'higher_studies' },
  });

  const plListOne = await call('GET', '/placements', { token: plProfOneToken });
  ok(plListOne.status === 200 && plListOne.data.summary.total === 3 && plListOne.data.summary.placed === 1 &&
    plListOne.data.summary.placement_rate === 50 && plListOne.data.summary.average_package_lpa === 10 &&
    plListOne.data.summary.highest_package_lpa === 10,
  'placement summary computes eligible rate and package metrics accurately');

  const plFiltered = await call('GET', '/placements?status=placed&department=CSE&q=Zoho', { token: plProfOneToken });
  ok(plFiltered.status === 200 && plFiltered.data.records.length === 1 && plFiltered.data.records[0].id === rec1.data.record.id,
    'placement records support status, department, and keyword filtering');

  const plListTwo = await call('GET', '/placements', { token: plProfTwoToken });
  ok(plListTwo.status === 200 && plListTwo.data.records.length === 0,
    'placements are isolated per college');
  ok((await call('PUT', `/placements/${rec1.data.record.id}`, {
    token: plProfTwoToken,
    body: { student_name: 'Hacked', department: 'CSE', graduation_year: '2026', status: 'not_placed' },
  })).status === 404, 'professor from another college cannot update another college’s placement record');
  ok((await call('DELETE', `/placements/${rec1.data.record.id}`, { token: plProfTwoToken })).status === 404,
    'professor from another college cannot delete another college’s placement record');

  ok((await call('PUT', `/placements/${rec1.data.record.id}`, {
    token: plStudent.data.token,
    body: { student_name: 'Hacked', department: 'CSE', graduation_year: '2026', status: 'not_placed' },
  })).status === 403, 'student cannot update a placement record');
  ok((await call('DELETE', `/placements/${rec1.data.record.id}`, { token: plStudent.data.token })).status === 403,
    'student cannot delete a placement record');

  const updatedRec = await call('PUT', `/placements/${rec1.data.record.id}`, {
    token: plProfOneToken,
    body: { student_name: 'Placement Student', department: 'CSE', graduation_year: '2026', status: 'placed', company: 'Zoho', package_lpa: 12 },
  });
  ok(updatedRec.status === 200 && updatedRec.data.record.package_lpa === 12,
    'professor can update a placement record in their college');

  ok((await call('DELETE', `/placements/${rec1.data.record.id}`, { token: plProfOneToken })).status === 204,
    'professor can delete a placement record in their college');
  ok((await call('GET', '/placements', { token: plProfOneToken })).data.summary.total === 2,
    'deleted placement record is removed from college summary');
} catch (e) {
  failed++; console.error('\nTEST CRASHED:', e);
}
server.close();
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
