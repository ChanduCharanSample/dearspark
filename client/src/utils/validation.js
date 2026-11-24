/**
 * Client-side validation.
 *
 * These rules mirror the server's express-validator chains — they exist to
 * give instant feedback, never to be trusted. The API remains authoritative.
 */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(value) {
  const email = String(value || '').trim();
  if (!email) return 'Enter your email address.';
  if (!EMAIL_RE.test(email)) return 'That doesn’t look like a valid email address.';
  return null;
}

/** 0–4 score matching the strength meter. */
export function passwordStrength(password) {
  const value = String(password || '');
  if (!value) return { score: 0, label: '', hint: 'Use 8+ characters, a number and a letter.' };

  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[A-Za-z]/.test(value) && /\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value) || (/[A-Z]/.test(value) && /[a-z]/.test(value) && value.length >= 10)) score += 1;

  const labels = ['', 'Fragile', 'Getting there', 'Strong', 'Beautifully strong'];
  const hints = [
    'Use 8+ characters, a number and a letter.',
    'Add a number — and make it longer.',
    'Good. A symbol or more length would make it stronger.',
    'Nice. One more twist and it’s excellent.',
    'This one would take a very long time to guess.',
  ];

  return { score, label: labels[score], hint: hints[score] };
}

export function validatePassword(password) {
  const value = String(password || '');
  if (!value) return 'Choose a password.';
  if (value.length < 8) return 'Use at least 8 characters.';
  if (value.length > 128) return 'That’s a little long — 128 characters max.';
  if (!/[A-Za-z]/.test(value)) return 'Include at least one letter.';
  if (!/\d/.test(value)) return 'Include at least one number.';
  return null;
}

export function validateName(name) {
  const value = String(name || '').trim();
  if (!value) return 'Tell us your name.';
  if (value.length < 2) return 'That’s a little short — 2 characters minimum.';
  if (value.length > 80) return 'Keep it under 80 characters.';
  return null;
}

export function validateRequired(value, message = 'This field is required.') {
  if (!String(value || '').trim()) return message;
  return null;
}

/** Future date check that tolerates a small clock skew. */
export function validateFutureDate(value, { minMinutesAhead = 0 } = {}) {
  if (!value) return 'Pick a date and time.';
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return 'That date doesn’t look right.';
  if (time <= Date.now()) return 'Time only moves forward — choose a moment in the future.';
  if (minMinutesAhead > 0 && time < Date.now() + minMinutesAhead * 60_000) {
    return `Choose at least ${minMinutesAhead} minute${minMinutesAhead > 1 ? 's' : ''} from now.`;
  }
  return null;
}

export default {
  validateEmail,
  validatePassword,
  validateName,
  validateRequired,
  validateFutureDate,
  passwordStrength,
};
