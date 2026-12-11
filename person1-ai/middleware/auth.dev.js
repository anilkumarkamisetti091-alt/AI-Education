// DEV ONLY. Pretends to log in using the header  x-user-id: s1 | p1 | par1
// Person 3's real JWT middleware replaces this. It must set req.user and provide requireRole(...roles).
const store = require('../data/store');
const { httpError } = require('../services/utils');

async function devAuth(req, res, next) {
  const id = req.header('x-user-id');
  req.user = id ? await store.getUser(id) : null;
  next();
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(httpError(401, 'Please log in (dev: send header x-user-id)'));
  if (!roles.includes(req.user.role)) return next(httpError(403, 'Not allowed for your role'));
  next();
};

module.exports = { devAuth, requireRole };
