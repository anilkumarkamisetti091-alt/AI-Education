const dns = require('node:dns').promises;

const EMAIL_RE = /^(?=.{1,64}@)(?!.*\.\.)[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])$/;
const NO_DNS_RECORD = new Set(['ENODATA', 'ENOTFOUND', 'EAI_NONAME']);

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 && EMAIL_RE.test(email);
}

function isNoDnsRecord(error) {
  return NO_DNS_RECORD.has(error.code);
}

async function hasMailDomain(email, resolver = dns) {
  const domain = email.slice(email.lastIndexOf('@') + 1);
  try {
    const records = await resolver.resolveMx(domain);
    if (records.some((record) => record.exchange === '.')) return false;
    if (records.length > 0) return true;
  } catch (error) {
    if (!isNoDnsRecord(error)) {
      throw Object.assign(new Error('Could not verify this email domain right now. Please try again.'), {
        status: 503,
        cause: error,
      });
    }
    if (error.code !== 'ENODATA') return false;
  }

  try {
    await resolver.lookup(domain);
    return true;
  } catch (error) {
    if (isNoDnsRecord(error)) return false;
    throw Object.assign(new Error('Could not verify this email domain right now. Please try again.'), {
      status: 503,
      cause: error,
    });
  }
}

module.exports = { isValidEmail, hasMailDomain };
