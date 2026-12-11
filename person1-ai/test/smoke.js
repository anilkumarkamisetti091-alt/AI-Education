// Runs the full demo flow against the running server.   1) npm start   2) npm test
const BASE = process.env.BASE || 'http://localhost:' + (process.env.PORT || 5000);

async function call(method, path, user, body) {
  const res = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { 'x-user-id': user } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${data.error}`);
  return data;
}
const step = (t) => console.log('\n=== ' + t);
const plus = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

(async () => {
  step('1. Student asks a doubt in Telugu (AI answers)');
  let { doubt } = await call('POST', '/doubts', 's1', { question: 'Solve 2x + 3 = 11', language: 'te' });
  console.log(doubt.status, '|', doubt.subject, '/', doubt.topic, '| confidence', doubt.confidence);

  step('2. Student is not satisfied -> Ask Professor');
  ({ doubt } = await call('POST', `/doubts/${doubt.id}/escalate`, 's1'));
  console.log(doubt.status, '| professor:', doubt.professor_id, '| reason:', doubt.escalated_reason);

  step('3. Hard doubt is auto-escalated by low AI confidence');
  const hard = (await call('POST', '/doubts', 's1', { question: 'Please escalate this very hard proof' })).doubt;
  console.log(hard.status, '| reason:', hard.escalated_reason);

  step('4. Professor sees the inbox and replies');
  const inbox = (await call('GET', '/doubts/inbox', 'p1')).doubts;
  console.log('inbox size:', inbox.length);
  const reply = await call('POST', `/doubts/${doubt.id}/reply`, 'p1', { message: 'Subtract 3 first, then divide by 2.' });
  console.log('doubt now:', reply.doubt.status);

  step('5. Student generates and takes a quiz');
  const { quiz } = await call('POST', '/quizzes/generate', 's1', { topic: 'Quadratic Equations', numQuestions: 5 });
  console.log(quiz.title, '| questions:', quiz.questions.length, '| answers hidden:', quiz.questions[0].correct_index === undefined);
  const result = await call('POST', `/quizzes/${quiz.id}/attempt`, 's1', { answers: [0, 1, 2, 3, null] });
  console.log('score', result.score + '/' + result.total, '| weak this quiz:', result.weak_topics_this_quiz);

  step('6. Insights: progress, weak areas, alerts');
  const ins = await call('GET', '/insights/me', 's1');
  console.log(ins.progress);
  console.log(ins.weak_areas.slice(0, 3).map((w) => `${w.topic}: ${w.level} (${w.accuracy}%)`));
  console.log(ins.alerts.map((a) => a.type + ': ' + a.message));

  step('7. Study planner');
  const { plan, weak_topics_used } = await call('POST', '/planner/generate', 's1', {
    subjects: [{ name: 'Mathematics', examDate: plus(10) }, { name: 'Physics', examDate: plus(15) }],
    dailyHours: 3, language: 'en',
  });
  console.log('days:', plan.days.length, '| day1 minutes:', plan.days[0].sessions.reduce((a, s) => a + s.minutes, 0), '| weak used:', weak_topics_used);

  step('8. Parent report preview');
  console.log((await call('POST', '/insights/me/report-preview', 's1', { language: 'te' })).report);

  step('9. Security checks (all should be rejected)');
  for (const [m, p, u, b] of [
    ['POST', '/doubts', 'p1', { question: 'x' }],      // professor cannot ask doubts
    ['GET', '/insights/me', null],                      // not logged in
    ['POST', '/doubts', 's1', {}],                      // empty
    ['POST', '/quizzes/generate', 's1', {}],            // no topic
  ]) {
    try { await call(m, p, u, b); console.log('NOT BLOCKED', p); } catch (e) { console.log('blocked ->', e.message); }
  }
  console.log('\nAll flows worked.');
})().catch((e) => { console.error('\nFAILED:', e.message); process.exit(1); });
