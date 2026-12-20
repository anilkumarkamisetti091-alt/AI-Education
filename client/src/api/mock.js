// Fake backend that lives inside the browser. It follows the SAME request/response shapes as the real API,
// so switching VITE_MOCK from 1 to 0 needs no page changes.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ago = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString(); };
let seq = 100;
const id = (p) => `${p}${++seq}`;
const fail = (status, message) => Object.assign(new Error(message), { status });

const db = {
  users: [
    { id: 's1', name: 'Ravi', email: 'student@demo.com', role: 'student', language: 'te', invite_code: 'RAVI01' },
    { id: 'p1', name: 'Dr. Lakshmi', email: 'professor@demo.com', role: 'professor', language: 'te' },
    { id: 'par1', name: 'Suresh', email: 'parent@demo.com', role: 'parent', language: 'te', children: ['s1'] },
  ],
  doubts: [], replies: [], quizzes: [], notifications: [], plans: {}, careerRoadmaps: {}, placements: [],
  links: [], // { id, parent_id, student_id, status }
  attempts: [
    { student_id: 's1', percent: 80, topic_results: { Trigonometry: { correct: 2, total: 2 }, 'Quadratic Equations': { correct: 2, total: 3 } }, created_at: ago(6) },
    { student_id: 's1', percent: 60, topic_results: { Trigonometry: { correct: 2, total: 2 }, 'Quadratic Equations': { correct: 1, total: 3 } }, created_at: ago(4) },
    { student_id: 's1', percent: 40, topic_results: { Factorisation: { correct: 0, total: 3 }, 'Quadratic Equations': { correct: 2, total: 2 } }, created_at: ago(2) },
    { student_id: 's1', percent: 20, topic_results: { Factorisation: { correct: 0, total: 3 }, 'Quadratic Equations': { correct: 1, total: 2 } }, created_at: ago(1) },
  ],
};

const notify = (user_id, message, ref_id) =>
  db.notifications.push({ id: id('n'), user_id, message, ref_id, read: false, created_at: new Date().toISOString() });

function insightsFor(studentId) {
  const attempts = db.attempts.filter((a) => a.student_id === studentId);
  const doubts = db.doubts.filter((d) => d.student_id === studentId);
  const topics = {};
  for (const a of attempts) for (const [t, r] of Object.entries(a.topic_results)) {
    const x = (topics[t] ||= { topic: t, correct: 0, total: 0 });
    x.correct += r.correct; x.total += r.total;
  }
  const weak_areas = Object.values(topics).map((t) => {
    const accuracy = Math.round((t.correct / t.total) * 100);
    const weakness = Math.round((1 - t.correct / t.total) * 70) / 100;
    return { topic: t.topic, accuracy, quiz_questions: t.total, weakness, level: weakness >= 0.5 ? 'weak' : weakness >= 0.3 ? 'average' : 'strong' };
  }).sort((a, b) => b.weakness - a.weakness);
  const pcts = attempts.map((a) => a.percent);
  const avg = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
  const alerts = [];
  const worst = weak_areas.find((w) => w.level === 'weak');
  if (worst) alerts.push({ type: 'weak_topic', message: `Struggling with ${worst.topic} (${worst.accuracy}% correct).` });
  if (pcts.length >= 4 && (pcts[pcts.length - 4] + pcts[pcts.length - 3]) / 2 - (pcts[pcts.length - 2] + pcts[pcts.length - 1]) / 2 >= 15) {
    alerts.push({ type: 'falling_scores', message: 'Quiz scores are falling.' });
  }
  return {
    progress: { quizzes_taken: pcts.length, average_percent: avg, latest_percent: pcts.at(-1) ?? null, trend_points: 0,
      doubts_asked: doubts.length, doubts_resolved: doubts.filter((d) => d.status === 'resolved').length, streak_days: 3 },
    weak_areas, alerts,
  };
}

const hideAnswers = (q) => ({ ...q, questions: q.questions.map(({ correct_index, explanation, ...r }) => r) });

const mockCareerStreams = [
  { id: 'technology', label: 'Technology' },
  { id: 'science', label: 'Science' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'commerce', label: 'Commerce & Finance' },
  { id: 'arts', label: 'Arts & Media' },
  { id: 'public_service', label: 'Public Service' },
];
const mockCareerStages = [
  { id: 'after_10', label: 'After 10th' },
  { id: 'after_12', label: 'After 12th' },
  { id: 'undergraduate', label: 'Undergraduate' },
  { id: 'postgraduate', label: 'Postgraduate' },
];
const mockCareerGuides = [
  {
    id: 'software-ai-engineering', icon: '💻', title: 'Software & AI Engineering',
    tagline: 'Design web apps, cloud systems, and intelligent AI products.',
    stream: 'technology', streams: ['technology', 'science'], stages: ['after_10', 'after_12', 'undergraduate', 'postgraduate'], demand: 'High',
    overview: 'Software and AI engineers build applications, platforms, and ML systems across every industry.',
    key_subjects: ['Mathematics', 'Computer Science', 'Physics'],
    core_skills: ['Programming', 'Data structures & algorithms', 'Databases & APIs', 'Git & testing'],
    entrance_exams: ['JEE Main & Advanced', 'CUET UG', 'GATE (CS/DA)'],
    degrees: ['B.Tech CSE / AI & DS', 'BCA + MCA', 'B.Sc Computer Science'],
    roadmap_steps: [
      { phase: 'School (Class 9–12)', detail: 'Choose MPC/PCM and build coding basics.' },
      { phase: 'Undergraduate', detail: 'Learn data structures, databases, and ship 2–3 small projects.' },
    ],
    roles: ['Junior Developer', 'Full-Stack Engineer', 'ML / AI Engineer'],
    project_ideas: ['Study-tracker web app', 'Local-language quiz generator'],
    suggested_quiz_topic: 'Algorithms and Data Structures', suggested_subject: 'Computer Science',
  },
  {
    id: 'medicine-healthcare', icon: '🩺', title: 'Medicine & Healthcare',
    tagline: 'Care for patients as a doctor, pharmacist, nurse, or allied specialist.',
    stream: 'healthcare', streams: ['healthcare', 'science'], stages: ['after_10', 'after_12', 'undergraduate', 'postgraduate'], demand: 'Very High',
    overview: 'Healthcare spans hospitals, clinics, public health, pharmacy, and diagnostics.',
    key_subjects: ['Biology', 'Chemistry', 'Physics'],
    core_skills: ['Clinical reasoning', 'Empathy & communication', 'Scientific accuracy'],
    entrance_exams: ['NEET UG', 'NEET PG / INI-CET'],
    degrees: ['MBBS / BDS', 'B.Pharm', 'B.Sc Nursing / BPT'],
    roadmap_steps: [
      { phase: 'School (Class 11–12)', detail: 'Choose PCB and master NCERT concepts.' },
      { phase: 'Degree & Internships', detail: 'Complete clinical rotations and choose a specialty.' },
    ],
    roles: ['Physician', 'Clinical Pharmacist', 'Public Health Specialist'],
    project_ideas: ['Regional-language health awareness guide'],
    suggested_quiz_topic: 'Human Physiology', suggested_subject: 'Biology',
  },
  {
    id: 'chartered-accountancy-finance', icon: '💰', title: 'Chartered Accountancy & Finance',
    tagline: 'Advise organizations on auditing, taxation, and financial strategy.',
    stream: 'commerce', streams: ['commerce'], stages: ['after_10', 'after_12', 'undergraduate', 'postgraduate'], demand: 'High',
    overview: 'Finance careers span accounting, auditing, corporate finance, banking, and investments.',
    key_subjects: ['Accountancy', 'Economics', 'Business Studies'],
    core_skills: ['Accounting standards', 'Taxation', 'Excel & modeling'],
    entrance_exams: ['CA Foundation / Inter / Final', 'CUET UG', 'CAT / CFA'],
    degrees: ['B.Com (Hons)', 'Chartered Accountancy (CA)', 'MBA Finance'],
    roadmap_steps: [
      { phase: 'School (Class 11–12)', detail: 'Choose Commerce with Accountancy and Economics.' },
      { phase: 'Articleship & Qualification', detail: 'Gain hands-on audit and tax experience.' },
    ],
    roles: ['Chartered Accountant', 'Tax Consultant', 'Financial Analyst'],
    project_ideas: ['Company ratio analysis sheet'],
    suggested_quiz_topic: 'Financial Accounting Basics', suggested_subject: 'Accountancy',
  },
];

// [method, path pattern, handler(ctx)]   ctx = { user, body, params, query }
const routes = [
  ['POST', /^\/auth\/login$/, () => {
    throw fail(503, 'Sign-in requires the connected server.');
  }],
  ['POST', /^\/auth\/register$/, ({ body }) => {
    const email = String(body.email || '').trim().toLowerCase();
    const emailRe = /^(?=.{1,64}@)(?!.*\.\.)[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])$/;
    if (!String(body.name || '').trim() || email.length > 254 || !emailRe.test(email)) throw fail(400, 'Enter a valid name and email address');
    if (String(body.password || '').length < 6) throw fail(400, 'Password must be at least 6 characters');
    if (!['student', 'professor', 'parent', 'admin'].includes(body.role)) throw fail(400, 'Role must be student, professor, parent or administrator');
    if (body.role === 'admin' && !body.id_image) throw fail(400, 'A college ID image is required');
    if (body.role === 'admin' && String(body.password).length < 12) throw fail(400, 'Administrator password must be at least 12 characters');
    if (db.users.some((x) => x.email === email)) throw fail(409, 'Email already registered');
    const u = { id: id('u'), name: String(body.name).trim(), email, role: body.role === 'admin' ? 'student' : body.role, language: body.language || 'en', children: [] };
    db.users.push(u);
    return { token: 'mock-token', user: u };
  }],

  ['POST', /^\/doubts$/, ({ user, body }) => {
    const q = String(body.question || '').trim();
    if (!q && !body.image) throw fail(400, 'Send a question or a photo');
    const low = /escalate/i.test(q);
    const doubt = {
      id: id('d'), student_id: user.id, question: q || '(question from photo)', has_image: !!body.image, language: body.language || 'en',
      subject: 'Mathematics', topic: 'Linear Equations', confidence: low ? 0.3 : 0.9,
      ai_answer: `**[MOCK answer in ${body.language || 'en'}]**\n\n**Step 1:** Subtract 3 from both sides: 2x = 8\n\n**Step 2:** Divide both sides by 2: x = 4\n\n**Check:** 2(4) + 3 = 11 ✔`,
      follow_up_tip: 'Try solving 3x - 5 = 10 on your own.',
      status: low ? 'escalated' : 'ai', escalated_reason: low ? 'low_confidence' : null, professor_id: low ? 'p1' : null,
      created_at: new Date().toISOString(),
    };
    db.doubts.push(doubt);
    if (low) notify('p1', `New Mathematics doubt: ${q.slice(0, 60)}`, doubt.id);
    return { doubt };
  }],
  ['GET', /^\/doubts\/mine$/, ({ user }) => ({ doubts: db.doubts.filter((d) => d.student_id === user.id).reverse() })],
  ['GET', /^\/doubts\/inbox$/, ({ query }) => ({ doubts: db.doubts.filter((d) => d.status === (query.status || 'escalated')) })],
  ['GET', /^\/doubts\/([^/]+)$/, ({ params }) => {
    const doubt = db.doubts.find((d) => d.id === params[0]);
    if (!doubt) throw fail(404, 'Doubt not found');
    return { doubt, replies: db.replies.filter((r) => r.doubt_id === doubt.id) };
  }],
  ['POST', /^\/doubts\/([^/]+)\/escalate$/, ({ params }) => {
    const doubt = db.doubts.find((d) => d.id === params[0]);
    if (!doubt) throw fail(404, 'Doubt not found');
    Object.assign(doubt, { status: 'escalated', escalated_reason: 'student_request', professor_id: 'p1' });
    notify('p1', `New ${doubt.subject} doubt: ${doubt.question.slice(0, 60)}`, doubt.id);
    return { doubt };
  }],
  ['POST', /^\/doubts\/([^/]+)\/reply$/, ({ user, params, body }) => {
    const doubt = db.doubts.find((d) => d.id === params[0]);
    if (!doubt) throw fail(404, 'Doubt not found');
    if (!String(body.message || '').trim()) throw fail(400, 'Reply message is required');
    const reply = { id: id('r'), doubt_id: doubt.id, sender_id: user.id, sender_name: user.name, message: body.message, created_at: new Date().toISOString() };
    db.replies.push(reply);
    Object.assign(doubt, { status: 'resolved', professor_id: user.id });
    notify(doubt.student_id, `${user.name} replied to your doubt`, doubt.id);
    return { reply, doubt };
  }],

  ['POST', /^\/quizzes\/generate$/, ({ user, body }) => {
    const topic = String(body.topic || '').trim();
    if (!topic && !body.notes) throw fail(400, 'Send a topic or some notes');
    const n = body.numQuestions === undefined ? 5 : Number(body.numQuestions);
    if (!Number.isInteger(n) || n < 1 || n > 100) throw fail(400, 'numQuestions must be an integer between 1 and 100');
    const quiz = {
      id: id('q'), title: `[MOCK] ${topic || 'Notes'} quiz`, topic,
      questions: Array.from({ length: n }, (_, i) => ({
        question: `Sample question ${i + 1} about ${topic || 'your notes'}?`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'], correct_index: i % 4,
        topic: i % 2 === 0 ? topic || 'General' : 'Factorisation', explanation: `Option ${'ABCD'[i % 4]} is correct (mock).`,
      })),
    };
    db.quizzes.push(quiz);
    return { quiz: user.role === 'student' ? hideAnswers(quiz) : quiz };
  }],
  ['POST', /^\/quizzes\/([^/]+)\/attempt$/, ({ user, params, body }) => {
    const quiz = db.quizzes.find((q) => q.id === params[0]);
    if (!quiz) throw fail(404, 'Quiz not found');
    if (!Array.isArray(body.answers) || body.answers.length !== quiz.questions.length) throw fail(400, `answers must have ${quiz.questions.length} items`);
    let score = 0; const topic_results = {};
    const review = quiz.questions.map((q, i) => {
      const chosen = Number.isInteger(body.answers[i]) ? body.answers[i] : null;
      const correct = chosen === q.correct_index; if (correct) score++;
      const t = (topic_results[q.topic] ||= { correct: 0, total: 0 }); t.total++; if (correct) t.correct++;
      return { question: q.question, options: q.options, chosen, correct_index: q.correct_index, correct, topic: q.topic, explanation: q.explanation };
    });
    const total = quiz.questions.length; const percent = Math.round((score / total) * 100);
    db.attempts.push({ student_id: user.id, percent, topic_results, created_at: new Date().toISOString() });
    return { score, total, percent, review, weak_topics_this_quiz: Object.entries(topic_results).filter(([, r]) => r.correct / r.total < 0.5).map(([t]) => t) };
  }],

  ['POST', /^\/planner\/generate$/, ({ user, body }) => {
    if (!body.dailyHours) throw fail(400, 'dailyHours is required');
    if (!body.subjects?.length) throw fail(400, 'Add at least one subject');
    const limit = Math.round(body.dailyHours * 60); const t = today();
    const r5 = (n) => Math.max(10, Math.round(n / 5) * 5);
    const plan = {
      summary: '[MOCK] Focus on the subject with the nearest exam first and revise weak topics every day.',
      days: Array.from({ length: 7 }, (_, i) => {
        const subject = body.subjects[i % body.subjects.length].name;
        return { date: plusDays(t, i), sessions: [
          { subject, topic: 'Core concepts', minutes: r5(limit * 0.6), type: 'learn' },
          { subject, topic: 'Practice problems', minutes: r5(limit * 0.4), type: i === 6 ? 'mock_test' : 'practice' } ] };
      }),
      milestones: body.subjects.map((s) => ({ subject: s.name, by_date: s.examDate, goal: 'Finish syllabus + 2 mock tests' })),
      tips: ['Sleep 7-8 hours', 'Revise before sleeping'],
    };
    db.plans[user.id] = plan;
    return { plan, weak_topics_used: ['Factorisation'] };
  }],
  ['GET', /^\/planner\/me$/, ({ user }) => { if (!db.plans[user.id]) throw fail(404, 'No study plan yet'); return { plan: db.plans[user.id] }; }],

  ['GET', /^\/careers\/guides$/, ({ query }) => {
    const s = String(query.stream || '').toLowerCase();
    const st = String(query.stage || '').toLowerCase();
    const q = String(query.q || '').toLowerCase();
    const guides = mockCareerGuides.filter((g) => {
      if (s && s !== 'all' && g.stream !== s && !g.streams.includes(s)) return false;
      if (st && st !== 'all' && !g.stages.includes(st)) return false;
      if (q && ![g.title, g.tagline, g.overview, ...g.core_skills, ...g.entrance_exams].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    return { guides, streams: mockCareerStreams, stages: mockCareerStages };
  }],
  ['GET', /^\/careers\/guides\/([^/]+)$/, ({ params }) => {
    const guide = mockCareerGuides.find((g) => g.id === params[0]);
    if (!guide) throw fail(404, 'Career guide not found');
    return { guide };
  }],
  ['POST', /^\/careers\/roadmap$/, ({ user, body }) => {
    const currentStage = String(body.currentStage || '').trim();
    const stream = String(body.stream || '').trim();
    const interests = String(body.interests || '').trim();
    if (!currentStage || !stream || !interests) throw fail(400, 'Please fill stage, stream, and interests');
    const primary = String(body.targetCareer || '').trim() || 'Software & AI Engineering';
    const roadmap = {
      summary: `[MOCK roadmap in ${body.language || 'en'}] Based on ${stream} and ${interests}, ${primary} is a strong match to explore.`,
      target_career: primary,
      matches: [{ title: primary, fit_reason: `Matches your interest in ${interests}.`, first_step: 'Read the guide and pick two starter skills.' }],
      phases: [
        { phase: 'Next 30 Days', goal: 'Build clarity', actions: ['Strengthen weak topics with EduConnect quizzes.', 'Review key entrance exams.'] },
        { phase: 'Months 2–6', goal: 'Build core skills', actions: ['Complete one beginner module.', 'Start a small project.'] },
      ],
      skills_to_build: ['Problem solving', 'Communication', 'Core subject mastery'],
      exams_and_degrees: ['Relevant entrance exam for your stream', 'Accredited degree or diploma'],
      tips: ['Stay consistent every week.', 'Keep one backup option open.'],
    };
    const record = { id: id('cr'), created_at: new Date().toISOString(), profile: { currentStage, stream, interests, strengths: body.strengths || '', targetCareer: body.targetCareer || '' }, roadmap };
    db.careerRoadmaps[user.id] = record;
    return { ...record, weak_topics_used: ['Factorisation'] };
  }],
  ['GET', /^\/careers\/roadmap\/me$/, ({ user }) => {
    if (!db.careerRoadmaps[user.id]) throw fail(404, 'No career roadmap yet');
    return db.careerRoadmaps[user.id];
  }],

  ['GET', /^\/placements$/, ({ user }) => {
    if (user.role !== 'professor') throw fail(403, 'Not allowed for your role');
    const records = [...db.placements];
    const placed = records.filter((r) => r.status === 'placed');
    const pkgs = placed.map((r) => Number(r.package_lpa)).filter((n) => n > 0);
    const higher = records.filter((r) => r.status === 'higher_studies').length;
    const eligible = records.length - higher;
    return {
      college: { id: 'mock-college', name: 'Demo College' },
      summary: {
        total: records.length,
        placed: placed.length,
        interviewing: records.filter((r) => r.status === 'interviewing').length,
        offer_pending: records.filter((r) => r.status === 'offer_pending').length,
        higher_studies: higher,
        not_placed: records.filter((r) => r.status === 'not_placed').length,
        placement_rate: eligible > 0 ? Math.round((placed.length / eligible) * 100) : 0,
        average_package_lpa: pkgs.length ? Math.round((pkgs.reduce((a, b) => a + b, 0) / pkgs.length) * 100) / 100 : null,
        highest_package_lpa: pkgs.length ? Math.max(...pkgs) : null,
      },
      records,
      students: db.users.filter((u) => u.role === 'student').map(({ id: sid, name, email }) => ({ id: sid, name, email })),
      filters: {
        departments: [...new Set(records.map((r) => r.department))].sort(),
        years: [...new Set(records.map((r) => r.graduation_year))].sort((a, b) => b.localeCompare(a)),
      },
    };
  }],
  ['POST', /^\/placements$/, ({ user, body }) => {
    if (user.role !== 'professor') throw fail(403, 'Not allowed for your role');
    if (!String(body.student_name || '').trim() || !String(body.department || '').trim()) throw fail(400, 'Student name and department are required');
    const record = { id: id('plm'), ...body, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    db.placements.unshift(record);
    return { record };
  }],
  ['PUT', /^\/placements\/([^/]+)$/, ({ user, params, body }) => {
    if (user.role !== 'professor') throw fail(403, 'Not allowed for your role');
    const existing = db.placements.find((r) => r.id === params[0]);
    if (!existing) throw fail(404, 'Placement record not found');
    Object.assign(existing, body, { updated_at: new Date().toISOString() });
    return { record: existing };
  }],
  ['DELETE', /^\/placements\/([^/]+)$/, ({ user, params }) => {
    if (user.role !== 'professor') throw fail(403, 'Not allowed for your role');
    const idx = db.placements.findIndex((r) => r.id === params[0]);
    if (idx < 0) throw fail(404, 'Placement record not found');
    db.placements.splice(idx, 1);
    return {};
  }],

  ['GET', /^\/insights\/me$/, ({ user }) => insightsFor(user.id)],
  ['POST', /^\/insights\/me\/report-preview$/, ({ user, body }) => ({
    report: `[MOCK report in ${body.language || 'en'}] ${user.name} studied well this week. Strong in Trigonometry; needs more practice in Factorisation. Please encourage 20 minutes of daily practice.` })],

  ['GET', /^\/notifications$/, ({ user }) => {
    const notifications = db.notifications.filter((n) => n.user_id === user.id).reverse().slice(0, 30);
    return { notifications, unread: notifications.filter((n) => !n.read).length };
  }],

  ['GET', /^\/parent\/children$/, ({ user }) => ({ children: db.users.filter((u) => (user.children || []).includes(u.id)).map((u) => ({ id: u.id, name: u.name })) })],
  ['GET', /^\/parent\/children\/([^/]+)\/overview$/, ({ user, params }) => {
    if (!(user.children || []).includes(params[0])) throw fail(403, 'You can only see your own child');
    const child = db.users.find((u) => u.id === params[0]);
    return { child: { id: child.id, name: child.name }, ...insightsFor(child.id),
      report: `[MOCK] ${child.name} studied well this week. Strong in Trigonometry; needs more practice in Factorisation. Please encourage 20 minutes of daily practice.` };
  }],
  ['POST', /^\/parent\/link$/, ({ user, body }) => {
    const ident = String(body.identifier || '').trim();
    if (!ident) throw fail(400, 'Enter the student email or invite code');
    const student = db.users.find((u) => u.role === 'student' && (u.email === ident.toLowerCase() || u.invite_code === ident.toUpperCase()));
    if (!student) throw fail(404, 'No student found with that email or code');
    if (!db.links.some((l) => l.parent_id === user.id && l.student_id === student.id)) {
      db.links.push({ id: id('pl'), parent_id: user.id, student_id: student.id, status: 'pending' });
      notify(student.id, `${user.name} wants to view your progress. Approve in your dashboard.`, user.id);
    }
    return { status: 'pending' };
  }],
  ['GET', /^\/links\/pending$/, ({ user }) => ({
    requests: db.links.filter((l) => l.student_id === user.id && l.status === 'pending')
      .map((l) => ({ id: l.id, parent_name: db.users.find((u) => u.id === l.parent_id)?.name, created_at: new Date().toISOString() })) })],
  ['PUT', /^\/links\/([^/]+)\/(approve|reject)$/, ({ user, params }) => {
    const link = db.links.find((l) => l.id === params[0] && l.student_id === user.id);
    if (!link) throw fail(404, 'Request not found');
    link.status = params[1] === 'approve' ? 'approved' : 'rejected';
    if (link.status === 'approved') {
      const parent = db.users.find((u) => u.id === link.parent_id);
      parent.children = [...new Set([...(parent.children || []), link.student_id])];
    }
    return { status: link.status };
  }],
  ['GET', /^\/auth\/me$/, ({ user }) => ({ user })],
  ['POST', /^\/notifications\/read$/, ({ user }) => { db.notifications.filter((n) => n.user_id === user.id).forEach((n) => (n.read = true)); return { ok: true }; }],
];

export async function mockRequest(method, fullPath, body, session) {
  await sleep(350);
  const [path, qs] = fullPath.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  const userId = session?.devUserId || session?.user?.id;
  const user = db.users.find((u) => u.id === userId) || null;
  const isAuthRoute = path === '/auth/login' || path === '/auth/register';
  if (!user && !isAuthRoute) throw fail(401, 'Please log in');
  for (const [m, re, handler] of routes) {
    const match = path.match(re);
    if (m === method && match) return structuredClone(handler({ user, body: body || {}, params: match.slice(1), query }));
  }
  throw fail(404, `Mock backend has no route ${method} ${path}`);
}
