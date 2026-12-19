// Builds the Express app (no listening, no cron), so tests can start it too.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { attachUser, requireRole, requireCollege, requirePlatformAdmin } = require('./middleware/auth');
const { MOCK, MODEL } = require('./services/ai');

function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render/Vercel proxies, so rate limits see the real visitor IP

  app.use(helmet({ contentSecurityPolicy: false }));
  const origins = (process.env.FRONTEND_URL || '').split(',').map((s) => s.trim()).filter(Boolean);
  app.use(cors(origins.length ? { origin: origins } : { origin: true })); // tokens are sent in a header (no cookies), so open CORS is safe
  app.use(express.json({ limit: '8mb' })); // photos arrive as base64
  app.use(attachUser);

  app.get('/health', (req, res) => res.json({ ok: true, ai_mock: MOCK, model: MODEL, time: new Date().toISOString() }));

  // Rate limits protect the login and the AI bill
  const msg = (text) => ({ error: text });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_RATE_LIMIT || 200),
    standardHeaders: 'draft-7', legacyHeaders: false, message: msg('Too many attempts. Please wait a few minutes.'),
  });
  const aiLimiter = rateLimit({
    windowMs: 60 * 1000, limit: Number(process.env.AI_RATE_LIMIT || 30),
    keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
    standardHeaders: 'draft-7', legacyHeaders: false, message: msg('You are sending requests too fast. Please wait a minute.'),
  });
  app.use(['/api/doubts', '/api/quizzes/generate', '/api/planner/generate', '/api/insights/me/report-preview', '/api/careers/roadmap'],
    (req, res, next) => (req.method === 'POST' ? aiLimiter(req, res, next) : next()));

  app.use('/api', require('./routes/core.routes')({ requireRole, requireCollege, requirePlatformAdmin, authLimiter })); // Person 3
  app.use('/api', require('./routes/ai.routes')({ requireRole, requireCollege })); // Person 1
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // Serve the built React app from the same server (one deployment for everything)
  const staticDir = process.env.STATIC_DIR || path.join(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(staticDir, 'index.html')) : next()));
  }

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 && !err.status ? 'Server error' : err.message });
  });
  return app;
}

module.exports = { createApp };
