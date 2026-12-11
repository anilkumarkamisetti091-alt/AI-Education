require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const store = require('../data/store');
const db = require('../db');
const { isValidEmail } = require('../services/validation');

async function main() {
  const name = String(process.env.ADMIN_NAME || '').trim();
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!name || !isValidEmail(email)) throw new Error('Set ADMIN_NAME and a valid ADMIN_EMAIL before bootstrapping.');
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
  if (await store.getUserByEmail(email)) throw new Error('A user with that email already exists; choose a different administrator address.');

  await store.createUser({
    name,
    email,
    role: 'admin',
    language: 'en',
    verified: true,
    password_hash: await bcrypt.hash(password, 12),
  });
  console.log('Administrator account created.');
}

main()
  .catch((error) => {
    console.error(`Admin setup failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
