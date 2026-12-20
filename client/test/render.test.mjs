// npm run test:render  -> renders every page once (server-side) to catch crashes like typos or missing imports
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';

const store = { ec_session: JSON.stringify({ token: 'render-test-token', user: { id: 's1', name: 'Ravi', role: 'student', language: 'te' } }) };
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] };
globalThis.document = { documentElement: {} };

const vite = await createServer({ plugins: [react()], server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { LanguageProvider } = await vite.ssrLoadModule('/src/context/LanguageContext.jsx');
const { AuthProvider } = await vite.ssrLoadModule('/src/context/AuthContext.jsx');

const pages = ['Landing', 'Login', 'Register', 'ForgotPassword', 'AccountSettings', 'student/Dashboard', 'student/DoubtSolver', 'student/Quiz', 'student/Planner', 'student/CareerGuides',
  'professor/DoubtInbox', 'professor/CreateQuiz', 'professor/Placements', 'ClassHub', 'student/SafetyReport', 'student/Fees', 'SafetyReportQueue',
  'CommunicationsSettings', 'admin/Fees', 'admin/Cohorts', 'admin/ProfessorAnalytics',
  'parent/Dashboard', 'parent/LinkChild', 'AdminLogin', 'admin/Dashboard', 'admin/Users', 'admin/Applications', 'admin/Colleges'];
let failed = 0;
for (const p of pages) {
  try {
    const mod = await vite.ssrLoadModule(`/src/pages/${p}.jsx`);
    const html = renderToString(h(LanguageProvider, null, h(AuthProvider, null, h(StaticRouter, { location: '/' }, h(mod.default)))));
    if (p === 'Login' && /student@demo\.com|professor@demo\.com|parent@demo\.com|demoLogin|demoHint/.test(html)) {
      throw new Error('login page exposes example credentials');
    }
    if (p === 'Login' && /login-role/.test(html)) throw new Error('login should infer the account role after credential verification');
    if (p === 'Register' && /<option value="admin"/.test(html)) throw new Error('registration page allows public admin registration');
    console.log(`  ✓ ${p} (${html.length} chars)`);
  } catch (e) { failed++; console.log(`  ✗ ${p}: ${e.message}`); }
}
try {
  const Register = (await vite.ssrLoadModule('/src/pages/Register.jsx')).default;
  const html = renderToString(h(LanguageProvider, null, h(AuthProvider, null, h(StaticRouter, {
    location: { pathname: '/register', state: { email: 'new.parent@example.com', role: 'parent' } },
  }, h(Register)))));
  if (!html.includes('value="new.parent@example.com"') || !html.includes('<option value="parent" selected="">Parent</option>')) {
    throw new Error('registration did not prefill the attempted email and account role');
  }
  console.log('  ✓ Register accepts an email and role hint');
} catch (e) { failed++; console.log(`  ✗ Register prefill: ${e.message}`); }
// the app shell with navigation
try {
  const Layout = (await vite.ssrLoadModule('/src/components/Layout.jsx')).default;
  const html = renderToString(h(LanguageProvider, null, h(AuthProvider, null, h(StaticRouter, { location: '/student' }, h(Layout)))));
  if (!html.includes('Your account is active. Personal learning is available now') || html.includes('/student/classes') || html.includes('/professor/placements')) {
    throw new Error('unassigned student should see the college-pending notice and no class/placement navigation');
  }
  console.log(`  ✓ Layout (${html.length} chars)`);
} catch (e) { failed++; console.log(`  ✗ Layout: ${e.message}`); }
await vite.close();
console.log(failed ? `${failed} page(s) crashed` : 'All pages render.');
process.exit(failed ? 1 : 0);
