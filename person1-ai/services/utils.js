const { LANGUAGES } = require('./constants');

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Lets us write async route handlers without try/catch everywhere
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Returns a valid language code (en/te/hi/ta), defaults to English
function normLang(code) {
  return LANGUAGES[code] ? code : 'en';
}

const todayISO = () => new Date().toISOString().slice(0, 10);

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function addDaysISO(iso, days) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

module.exports = { httpError, asyncHandler, normLang, todayISO, clamp, round, addDaysISO };
