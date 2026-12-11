// Real login: JWT tokens + role checks. Replaces Person 1's fake auth.dev.js.
const jwt = require('jsonwebtoken');
const store = require('../data/store');
const { httpError } = require('../services/utils');

const IS_PROD = process.env.NODE_ENV === 'production';
if (IS_PROD && !process.env.JWT_SECRET) throw new Error('JWT_SECRET must be set in production');
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
if (!process.env.JWT_SECRET) console.warn('[auth] JWT_SECRET not set. Using an insecure dev secret.');

const signToken = (user) => jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: '7d' });

// Runs on every request. Sets req.user if the token is valid; never blocks (requireRole does that).
async function attachUser(req, res, next) {
  try {
    const header = req.header('authorization') || '';
    if (header.startsWith('Bearer ')) {
      const payload = jwt.verify(header.slice(7), SECRET);
      req.user = await store.getUser(payload.sub);
    } else if (process.env.ALLOW_DEV_HEADER === '1' && req.header('x-user-id')) {
      // DEMO ONLY: lets the frontend's "Quick demo login" buttons work. Anyone can pretend to be anyone. Turn off after the demo.
      req.user = await store.getUser(req.header('x-user-id'));
    }
  } catch {
    req.user = null; // bad or expired token = logged out
  }
  if (req.user && !req.user.active) req.user = null;
  next();
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(httpError(401, 'Please log in'));
  if (!roles.includes(req.user.role)) return next(httpError(403, 'Not allowed for your role'));
  if (req.user.role === 'professor' && !req.user.verified && !req.allowUnverifiedProfessor) {
    return next(httpError(403, 'Professor account is awaiting administrator approval'));
  }
  next();
};

const requireCollege = (req, res, next) => {
  if (!req.user) return next(httpError(401, 'Please log in'));
  if (!req.user.college_id) {
    return next(httpError(403, 'Your account is active, but college access is pending association by the platform owner.'));
  }
  next();
};

const requirePlatformAdmin = (req, res, next) => {
  if (!req.user) return next(httpError(401, 'Please log in'));
  if (req.user.role !== 'admin' || req.user.college_id) return next(httpError(403, 'Only the platform owner can access this resource'));
  next();
};

module.exports = { signToken, attachUser, requireRole, requireCollege, requirePlatformAdmin };
