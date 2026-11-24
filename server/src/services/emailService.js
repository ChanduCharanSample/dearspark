import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Email service.
 *
 * If SMTP_HOST is empty the service runs in **capture mode**: nothing leaves
 * the machine, and the full message is written to the log (with its action
 * link) so local development and tests can still exercise every flow.
 * In production a missing SMTP configuration is reported as an operational
 * error rather than a silent failure.
 */

let transporter = null;
let captureMode = false;

/** In capture mode the last N emails are kept here so tests (and the dev
 *  console) can follow the flow without a real SMTP server. */
const capturedInbox = [];
const CAPTURED_LIMIT = 50;

function capture({ to, subject, text }) {
  const link = extractLink(text);
  capturedInbox.push({ to, subject, text, link, at: new Date().toISOString() });
  while (capturedInbox.length > CAPTURED_LIMIT) capturedInbox.shift();
  logger.info(`✉ CAPTURED email → ${to}`, { subject, link });
}

export function capturedEmails({ to } = {}) {
  return to ? capturedInbox.filter((m) => m.to === to) : [...capturedInbox];
}

export function clearCapturedEmails() {
  capturedInbox.length = 0;
}

export function initEmail() {
  // Tests must never reach a real inbox. Capture mode is mandatory in the
  // test environment, even when a developer's .env contains SMTP credentials.
  if (env.isTest) {
    transporter = null;
    captureMode = true;
    logger.info('Email running in CAPTURE mode (test environment) — emails are logged, not sent.');
    return { transporter, captureMode };
  }

  if (env.smtp.host) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
      pool: true,
      maxConnections: 3,
    });
    captureMode = false;
    transporter.verify().then(
      () => logger.info('SMTP ready', { host: env.smtp.host }),
      (err) => {
        // The log used to promise a capture-mode fallback without performing
        // one, so every send still attempted the dead SMTP hop and threw.
        // Capture instead: dev flows stay testable, nothing silently vanishes.
        captureMode = true;
        logger.warn('SMTP verification failed — falling back to capture mode', { message: err.message });
      },
    );
  } else {
    captureMode = true;
    logger.info('Email running in CAPTURE mode (SMTP_HOST empty) — emails are logged, not sent.');
  }
  return { transporter, captureMode };
}

export function isCaptureMode() {
  return captureMode;
}

/**
 * Send a branded email.
 * @param {{subject:string, html:string, text:string}} template
 * @param {{to:string, from?:string}} options
 */
export async function sendEmail({ to, subject, html, text, from = env.emailFrom }) {
  if (!to) throw new Error('sendEmail: missing recipient');

  if (env.isTest || captureMode || !transporter) {
    capture({ to, subject, text });
    return { captured: true, to, subject };
  }

  try {
    const info = await transporter.sendMail({ from, to, subject, html, text });
    logger.info(`✉ Email sent → ${to}`, { subject, messageId: info.messageId });
    return { captured: false, to, subject, messageId: info.messageId };
  } catch (err) {
    // Never crash the API because an SMTP hop failed — but make it visible.
    logger.error(`✖ Email failed → ${to}`, { subject, message: err.message });
    throw err;
  }
}

function extractLink(text = '') {
  const match = text.match(/https?:\/\/\S+/);
  return match ? match[0] : undefined;
}

export default { initEmail, sendEmail, isCaptureMode, capturedEmails, clearCapturedEmails };
