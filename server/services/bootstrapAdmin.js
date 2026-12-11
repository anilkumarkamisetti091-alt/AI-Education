const bcrypt = require('bcryptjs');
const store = require('../data/store');
const { isValidEmail } = require('./validation');

async function bootstrapAdminFromEnvironment() {
  const name = String(process.env.INITIAL_ADMIN_NAME || '').trim();
  const email = String(process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.INITIAL_ADMIN_PASSWORD || '');
  const configured = [name, email, password].filter(Boolean).length;

  if (configured === 0) return false;
  if (configured !== 3) throw new Error('Set all INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD values.');
  if (!isValidEmail(email)) throw new Error('INITIAL_ADMIN_EMAIL must be a valid email address.');
  if (password.length < 12) throw new Error('INITIAL_ADMIN_PASSWORD must be at least 12 characters.');

  if ((await store.listPlatformAdmins()).length > 0) return false;
  if (await store.getUserByEmail(email)) throw new Error('INITIAL_ADMIN_EMAIL is already used by another account.');

  await store.createUser({
    name,
    email,
    role: 'admin',
    language: 'en',
    verified: true,
    password_hash: await bcrypt.hash(password, 12),
  });
  return true;
}

module.exports = { bootstrapAdminFromEnvironment };
