// Sends email and records every message in the `outbox` table.
const nodemailer = require('nodemailer');
const store = require('../data/store');

let transporter = null;
const isAuthEmailConfigured = () => !!process.env.SMTP_HOST;
function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

async function sendEmail(user, { subject, text }) {
  const record = { user_id: user.id, channel: 'email', recipient: user.email, subject, body: text };
  const tx = getTransporter();
  if (!tx) {
    console.log(`[email:LOGGED] to ${user.email} | ${subject}\n${text}\n`);
    return store.addOutbox({ ...record, status: 'logged' });
  }
  try {
    await tx.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to: user.email, subject, text });
    return store.addOutbox({ ...record, status: 'sent' });
  } catch (err) {
    console.error('[email:FAILED]', err.message);
    return store.addOutbox({ ...record, status: 'failed', error: err.message });
  }
}

async function sendAuthEmail(email, { subject, text }) {
  const tx = getTransporter();
  if (!tx) {
    throw Object.assign(new Error('Email delivery is not configured. Set SMTP_HOST to enable password recovery.'), { status: 503 });
  }
  try {
    await tx.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to: email, subject, text });
  } catch (err) {
    console.error('[auth-email:FAILED]', err.message);
    throw Object.assign(new Error('Email could not be delivered. Check the SMTP settings and try again.'), { status: 502 });
  }
}

module.exports = { sendEmail, sendAuthEmail, isAuthEmailConfigured };
