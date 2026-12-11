require('dotenv').config({ quiet: true });
const { createApp } = require('./app');
const { startCron } = require('./services/cron');
const store = require('./data/store');

async function main() {
  if (await require('./services/bootstrapAdmin').bootstrapAdminFromEnvironment()) {
    console.log('[setup] initial admin account created');
  }
  // Optional test fixtures are only seeded when explicitly enabled.
  if (process.env.AUTO_SEED === '1' && Object.keys(await store.countUsers()).length === 0) {
    await require('./seed').seed();
    console.log('[seed] development fixtures created');
  }
  const PORT = process.env.PORT || 5000;
  createApp().listen(PORT, () => console.log(`EduConnect server on http://localhost:${PORT}`));
  if (process.env.ENABLE_CRON !== '0') startCron();
}

main().catch((e) => { console.error('Failed to start:', e); process.exit(1); });
