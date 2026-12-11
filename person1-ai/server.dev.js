// DEV SERVER so Person 1 can test alone. In the real project Person 3's server.js mounts the routes instead.
require('dotenv').config({ quiet: true });
const express = require('express');
const { devAuth, requireRole } = require('./middleware/auth.dev');
const aiRoutes = require('./routes/ai.routes');
const { MOCK, MODEL } = require('./services/ai');

const app = express();
app.use(express.json({ limit: '8mb' })); // photos arrive as base64, so allow bigger bodies
app.use(devAuth);

app.get('/health', (req, res) => res.json({ ok: true, mock: MOCK, model: MODEL }));
app.use('/api', aiRoutes({ requireRole }));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 && !err.status ? 'Server error' : err.message });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Person 1 AI server on http://localhost:${PORT}  (mock=${MOCK}, model=${MODEL})`));
