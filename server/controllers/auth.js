// Register, login, who-am-I
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const store = require('../data/store');
const { signToken } = require('../middleware/auth');
const { httpError, normLang } = require('../services/utils');
const { isValidEmail, hasMailDomain } = require('../services/validation');
const { sendAuthEmail, isAuthEmailConfigured } = require('../services/notify');
const { encryptImage } = require('../services/adminDocuments');
const { scanIdCard } = require('../services/idCardScanner');

const PUBLIC_ROLES = ['student', 'professor', 'parent'];
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_RESEND_MS = 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

// Never send the password hash to the browser
const safeUser = (u) => { const { password_hash, ...rest } = u; return rest; };

function hashCode(email, purpose, code) {
  const secret = process.env.JWT_SECRET || 'dev-secret-change-me';
  return crypto.createHmac('sha256', secret).update(`${email}\0${purpose}\0${code}`).digest('hex');
}

async function issueCode(email) {
  if (!isAuthEmailConfigured()) {
    throw httpError(503, 'Email delivery is not configured. Set SMTP_HOST to enable password recovery.');
  }
  const purpose = 'password_reset';
  const previous = await store.getAuthChallenge(email, purpose);
  if (previous && Date.now() - Date.parse(previous.created_at) < CODE_RESEND_MS) {
    throw httpError(429, 'Please wait a minute before requesting another code.');
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const createdAt = new Date();
  await store.saveAuthChallenge({
    email,
    purpose,
    code_hash: hashCode(email, purpose, code),
    payload: null,
    created_at: createdAt.toISOString(),
    expires_at: new Date(createdAt.getTime() + CODE_TTL_MS).toISOString(),
  });
  try {
    await sendAuthEmail(email, {
      subject: 'Reset your EduConnect password',
      text: `Your EduConnect password reset code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
    });
  } catch (error) {
    await store.deleteAuthChallenge(email, purpose);
    throw error;
  }
}

async function verifyCode(email, purpose, code) {
  const invalid = 'Verification code is invalid or expired';
  if (!/^\d{6}$/.test(code)) throw httpError(400, invalid);
  const challenge = await store.getAuthChallenge(email, purpose);
  if (!challenge || challenge.attempts >= MAX_CODE_ATTEMPTS || Date.parse(challenge.expires_at) <= Date.now()) {
    if (challenge) await store.deleteAuthChallenge(email, purpose);
    throw httpError(400, invalid);
  }

  const expected = Buffer.from(challenge.code_hash, 'hex');
  const actual = Buffer.from(hashCode(email, purpose, code), 'hex');
  if (!crypto.timingSafeEqual(expected, actual)) {
    await store.incrementAuthChallengeAttempts(email, purpose);
    const updated = await store.getAuthChallenge(email, purpose);
    if (updated?.attempts >= MAX_CODE_ATTEMPTS) await store.deleteAuthChallenge(email, purpose);
    throw httpError(400, invalid);
  }
  return challenge;
}

// POST /auth/register { name, email, password, role, language, grade? }
exports.register = async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 100);
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = req.body.role || 'student';

  if (!name) throw httpError(400, 'Name is required');
  if (!isValidEmail(email)) throw httpError(400, 'Enter a valid email address');
  if (!(await hasMailDomain(email))) throw httpError(400, 'Email domain cannot receive email');
  const college = await store.getCollegeByEmailDomain(email.slice(email.lastIndexOf('@') + 1));
  const requestedCollegeId = req.body.college_id ? String(req.body.college_id).trim() : '';
  const selectedCollege = requestedCollegeId
    ? (await store.listColleges()).find((c) => c.id === requestedCollegeId && c.active) || null
    : null;
  if (password.length < 6) throw httpError(400, 'Password must be at least 6 characters');
  if (role === 'admin') {
    if (process.env.ALLOW_PUBLIC_ADMIN_REGISTRATION !== '1') {
      throw httpError(403, 'Public administrator registration is disabled');
    }
    if (password.length < 12) throw httpError(400, 'Administrator password must be at least 12 characters');
    if (!req.body.id_image) throw httpError(400, 'A college ID image is required for administrator registration');
  } else if (!PUBLIC_ROLES.includes(role)) {
    throw httpError(400, 'Role must be student, professor or parent');
  }
  if (await store.getUserByEmail(email)) throw httpError(409, 'This email is already registered');

  let adminIdImage = null;
  let adminAuthorityImage = null;
  let adminScanReport = null;
  if (role === 'admin') {
    adminIdImage = encryptImage(req.body.id_image);
    adminAuthorityImage = req.body.authority_image ? encryptImage(req.body.authority_image) : null;
    adminScanReport = await scanIdCard({
      dataUrl: req.body.id_image,
      applicantName: name,
      applicantEmail: email,
      collegeName: selectedCollege?.name || college?.name || null,
    });
  }

  const user = await store.createUser({
    name,
    email,
    role: role === 'admin' ? 'student' : role,
    college_id: college?.id || null,
    language: normLang(req.body.language),
    password_hash: await bcrypt.hash(password, 10),
    grade: String(req.body.grade || '').trim().slice(0, 20) || null,
    verified: role === 'professor' &&
      process.env.NODE_ENV !== 'production' &&
      process.env.AUTO_VERIFY_PROFESSORS === '1',
    email_verified: true,
  });
  let adminApplication = null;
  if (role === 'admin') {
    adminApplication = await store.saveAdminApplication({
      user_id: user.id,
      college_id: college?.id || null,
      id_image: adminIdImage,
      authority_image: adminAuthorityImage,
      scan_report: adminScanReport,
    });
  }
  res.status(201).json({
    token: signToken(user),
    user: safeUser(user),
    ...(adminApplication ? { admin_application: adminApplication } : {}),
  });
};

// POST /auth/login   { email, password, college_id? }
exports.login = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const requestedCollegeId = req.body.college_id ? String(req.body.college_id).trim() : '';
  const user = await store.getUserByEmail(email);
  const requestedRole = req.body.role;
  // same message for "no such email" and "wrong password" so attackers learn nothing
  if (!user || user.role === 'admin' || !user.active || !user.email_verified ||
      !(await bcrypt.compare(String(req.body.password || ''), user.password_hash)) ||
      (requestedRole !== undefined && requestedRole !== user.role)) {
    throw httpError(401, 'Invalid email or password');
  }
  let currentUser = user;
  if (requestedCollegeId) {
    const selectedCollege = (await store.listColleges()).find((c) => c.id === requestedCollegeId && c.active);
    if (!selectedCollege) throw httpError(400, 'Selected college was not found');
    if (currentUser.college_id && currentUser.college_id !== selectedCollege.id) {
      throw httpError(401, 'Selected college does not match this account');
    }
    const emailDomain = email.slice(email.lastIndexOf('@') + 1);
    if (!currentUser.college_id && emailDomain === selectedCollege.email_domain.toLowerCase()) {
      const assigned = await store.assignUserToCollege(currentUser.id, selectedCollege.id);
      if (assigned && assigned !== false) currentUser = assigned;
    }
  }
  const adminApplication = await store.getAdminApplicationByUser(currentUser.id);
  res.json({
    token: signToken(currentUser),
    user: safeUser(currentUser),
    ...(adminApplication ? { admin_application_status: adminApplication.status } : {}),
  });
};

// POST /auth/admin-login { email, password, college_id? }
exports.adminLogin = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const requestedCollegeId = req.body.college_id ? String(req.body.college_id).trim() : '';
  const user = await store.getUserByEmail(email);
  if (!user || user.role !== 'admin' || !user.active ||
      !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) {
    throw httpError(401, 'Invalid administrator email or password');
  }
  if (requestedCollegeId && user.college_id) {
    if (user.college_id !== requestedCollegeId) {
      throw httpError(401, 'Selected college does not match this administrator account');
    }
  }
  res.json({ token: signToken(user), user: safeUser(user) });
};

// POST /auth/password-reset/request { email }
exports.requestPasswordReset = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!isValidEmail(email)) throw httpError(400, 'Enter a valid email address');
  if (!isAuthEmailConfigured()) {
    throw httpError(503, 'Email delivery is not configured. Set SMTP_HOST to enable password recovery.');
  }
  const user = await store.getUserByEmail(email);
  if (user) {
    try {
      await issueCode(email);
    } catch (error) {
      if (error.status !== 429) throw error;
    }
  }
  res.json({ message: 'If an account exists for that email, a password reset code has been sent.' });
};

// POST /auth/password-reset/confirm { email, code, password }
exports.confirmPasswordReset = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  const password = String(req.body.password || '');
  if (!isValidEmail(email)) throw httpError(400, 'Enter a valid email address');
  if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters');

  const challenge = await verifyCode(email, 'password_reset', code);
  const account = await store.getUserByEmail(email);
  if (!account || !(await store.consumeAuthChallenge(email, 'password_reset', challenge.code_hash))) {
    throw httpError(400, 'Verification code is invalid or expired');
  }
  await store.updatePassword(email, await bcrypt.hash(password, 10));
  res.json({ message: 'Password updated. You can now sign in with your new password.' });
};

// GET /auth/me
exports.me = async (req, res) => {
  if (!req.user) throw httpError(401, 'Please log in');
  const adminApplication = req.user.role !== 'admin' ? await store.getAdminApplicationByUser(req.user.id) : null;
  res.json({
    user: req.user,
    ...(adminApplication ? { admin_application_status: adminApplication.status } : {}),
  });
};

// DELETE /profile/account { password }
exports.deleteAccount = async (req, res) => {
  const password = String(req.body.password || '');
  const account = await store.getUserByEmail(req.user.email);
  if (!account || !(await bcrypt.compare(password, account.password_hash))) {
    throw httpError(401, 'Password is incorrect');
  }
  const deleted = await store.deleteUser(req.user.id);
  if (!deleted) throw httpError(409, 'The last administrator account cannot be deleted');
  res.status(204).end();
};
