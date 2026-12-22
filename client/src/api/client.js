// ALL backend calls go through this file. Pages never use fetch directly.
// VITE_MOCK=1  -> simulated learning data for UI development; account sign-in needs the server
// VITE_MOCK=0  -> connected backend at /api
import { mockRequest } from './mock.js';

const env = import.meta.env || {};
const MOCK = env.VITE_MOCK === '1';
const BASE = globalThis.__EC_API_BASE__ || env.VITE_API_URL || '/api'; // __EC_API_BASE__ is only a test hook

export const IS_MOCK = MOCK;

export function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem('ec_session') || 'null');
    return session?.devUserId ? null : session;
  } catch { return null; }
}

async function request(method, path, body) {
  const session = getSession();
  if (MOCK) return mockRequest(method, path, body, session);

  const headers = { 'Content-Type': 'application/json' };
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;   // real login (Person 3)
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the server. Check your internet or try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const get = (p) => request('GET', p);
const post = (p, b) => request('POST', p, b || {});

export const api = {
  colleges: {
    list: () => get('/colleges'),
  },
  auth: {
    login: (b) => post('/auth/login', b),
    adminLogin: (b) => post('/auth/admin-login', b),
    register: (b) => post('/auth/register', b),
    requestPasswordReset: (email) => post('/auth/password-reset/request', { email }),
    confirmPasswordReset: (b) => post('/auth/password-reset/confirm', b),
    me: () => get('/auth/me'),                   // -> { user } (students: includes invite_code)
    deleteAccount: (password) => request('DELETE', '/profile/account', { password }),
  },
  adminApplication: {
    mine: () => get('/admin/application/me'),
    submit: (body) => post('/admin/application', body),
  },
  doubts: {
    create: (b) => post('/doubts', b),                       // -> { doubt }
    escalate: (id) => post(`/doubts/${id}/escalate`),        // -> { doubt }
    mine: () => get('/doubts/mine'),                         // -> { doubts }
    inbox: (status = 'escalated') => get(`/doubts/inbox?status=${status}`), // -> { doubts }
    get: (id) => get(`/doubts/${id}`),                       // -> { doubt, replies }
    reply: (id, message) => post(`/doubts/${id}/reply`, { message }), // -> { reply, doubt }
  },
  quizzes: {
    generate: (b) => post('/quizzes/generate', b),           // -> { quiz }
    attempt: (id, answers) => post(`/quizzes/${id}/attempt`, { answers }), // -> { score, total, percent, review, ... }
  },
  classes: {
    list: () => get('/classes'),
    create: (b) => post('/classes', b),
    join: (code) => post('/classes/join', { code }),
    get: (id) => get(`/classes/${encodeURIComponent(id)}`),
    addMaterial: (id, body) => post(`/classes/${encodeURIComponent(id)}/materials`, body),
    analytics: (id) => get(`/classes/${encodeURIComponent(id)}/analytics`),
    rules: (id) => get(`/classes/${encodeURIComponent(id)}/rules`),
    addRule: (id, body) => post(`/classes/${encodeURIComponent(id)}/rules`, body),
    acknowledgeRule: (ruleId) => post(`/class-rules/${encodeURIComponent(ruleId)}/acknowledge`),
    assignments: (id) => get(`/classes/${encodeURIComponent(id)}/assignments`),
    createAssignment: (id, body) => post(`/classes/${encodeURIComponent(id)}/assignments`, body),
    submitAssignment: (id, body) => post(`/assignments/${encodeURIComponent(id)}/submissions`, body),
    submissions: (id) => get(`/assignments/${encodeURIComponent(id)}/submissions`),
    gradeSubmission: (assignmentId, studentId, body) => request('PUT', `/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentId)}`, body),
    attendance: (id, date) => get(`/classes/${encodeURIComponent(id)}/attendance${date ? `?date=${encodeURIComponent(date)}` : ''}`),
    markAttendance: (classId, studentId, body) => request('PUT', `/classes/${encodeURIComponent(classId)}/attendance/${encodeURIComponent(studentId)}`, body),
  },
  placements: {
    list: () => get('/placements'),
    create: (body) => post('/placements', body),
    update: (id, body) => request('PUT', `/placements/${encodeURIComponent(id)}`, body),
    remove: (id) => request('DELETE', `/placements/${encodeURIComponent(id)}`),
  },
  safetyReports: {
    create: (body) => post('/safety-reports', body),
    mine: () => get('/safety-reports/mine'),
    inbox: () => get('/safety-reports/inbox'),
    updateStatus: (id, status) => request('PUT', `/safety-reports/${encodeURIComponent(id)}/status`, { status }),
  },
  parentSharing: {
    list: () => get('/profile/parent-sharing'),
    update: (linkId, body) => request('PUT', `/links/${encodeURIComponent(linkId)}/sharing`, body),
  },
  cohorts: {
    list: () => get('/admin/cohorts'),
    create: (body) => post('/admin/cohorts', body),
    members: (id) => get(`/admin/cohorts/${encodeURIComponent(id)}/students`),
    addStudent: (id, studentId) => post(`/admin/cohorts/${encodeURIComponent(id)}/students/${encodeURIComponent(studentId)}`),
    removeStudent: (id, studentId) => request('DELETE', `/admin/cohorts/${encodeURIComponent(id)}/students/${encodeURIComponent(studentId)}`),
    announce: (id, body) => post(`/admin/cohorts/${encodeURIComponent(id)}/announcements`, body),
  },
  fees: {
    adminList: () => get('/admin/fees'),
    create: (body) => post('/admin/fees', body),
    receive: (id, body) => request('PUT', `/admin/fees/${encodeURIComponent(id)}/receive`, body),
    mine: () => get('/fees/mine'),
    parent: (studentId) => get(`/parent/children/${encodeURIComponent(studentId)}/fees`),
  },
  planner: {
    generate: (b) => post('/planner/generate', b),           // -> { plan }
    me: () => get('/planner/me'),                            // -> { plan }
  },
  careers: {
    guides: (params = {}) => {
      const qs = new URLSearchParams();
      if (params.stream && params.stream !== 'all') qs.set('stream', params.stream);
      if (params.stage && params.stage !== 'all') qs.set('stage', params.stage);
      if (params.q && params.q.trim()) qs.set('q', params.q.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return get(`/careers/guides${suffix}`);
    },
    guide: (id) => get(`/careers/guides/${encodeURIComponent(id)}`),
    generateRoadmap: (b) => post('/careers/roadmap', b),
    myRoadmap: () => get('/careers/roadmap/me'),
  },
  insights: {
    me: () => get('/insights/me'),                           // -> { progress, weak_areas, alerts }
    reportPreview: (language) => post('/insights/me/report-preview', { language }), // -> { report }
  },
  notifications: {
    list: () => get('/notifications'),                       // -> { notifications, unread }
    markRead: () => post('/notifications/read'),             // -> { ok: true }
  },
  parent: {                                                  // all three are Person 3's endpoints
    children: () => get('/parent/children'),                 // -> { children: [{ id, name }] }
    overview: (childId) => get(`/parent/children/${childId}/overview`), // -> { child, progress, weak_areas, alerts, report }
    link: (identifier) => post('/parent/link', { identifier }), // -> { status: 'pending' }
  },
  links: {                                                   // the STUDENT's side of parent linking (Person 3)
    pending: () => get('/links/pending'),                    // -> { requests: [{ id, parent_name, created_at }] }
    approve: (id) => request('PUT', `/links/${id}/approve`, {}), // -> { status: 'approved' }
    reject: (id) => request('PUT', `/links/${id}/reject`, {}),   // -> { status: 'rejected' }
  },
  admin: {
    users: () => get('/admin/users'),
    setUserActive: (id, active) => request('PUT', `/admin/users/${encodeURIComponent(id)}/status`, { active }),
    assignUserCollege: (id, college_id) => request('PUT', `/admin/users/${encodeURIComponent(id)}/college`, { college_id }),
    deleteUser: (id) => request('DELETE', `/admin/users/${encodeURIComponent(id)}`),
    professors: () => get('/admin/professors?status=pending'),
    allProfessors: (status = 'all') => get(`/admin/professors?status=${encodeURIComponent(status)}`),
    studentReports: () => get('/admin/student-reports'),
    verifyProfessor: (id) => post(`/admin/professors/${encodeURIComponent(id)}/verify`),
    professorAnalytics: () => get('/admin/professor-analytics'),
    colleges: () => get('/admin/colleges'),
    createCollege: (body) => post('/admin/colleges', body),
    applications: () => get('/admin/applications'),
    applicationImages: (id) => get(`/admin/applications/${encodeURIComponent(id)}/images`),
    reviewApplication: (id, body) => request('PUT', `/admin/applications/${encodeURIComponent(id)}`, body),
  },
};
