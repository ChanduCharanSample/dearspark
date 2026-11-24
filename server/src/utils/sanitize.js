/**
 * Input hygiene.
 *
 * Letter content is stored as PLAIN TEXT and always rendered through React
 * (which escapes), so we never rewrite the author's words into HTML. What we
 * do strip: control characters used for log injection, null bytes, and
 * excessive whitespace. Anything HTML-ish is neutralised by escaping `<` and
 * `>` only in single-line fields that end up inside emails/attributes.
 */

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Normalise a block of prose: strip control chars, unify newlines, trim. */
export const cleanText = (value) => {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(CONTROL_CHARS, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
};

/** Normalise a single line (titles, names, signatures). */
export const cleanLine = (value) => {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\r?\n/g, ' ')
    .replace(CONTROL_CHARS, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

/** Escape angle brackets — used when text is interpolated into emails. */
export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Very small, dependency free email normaliser. */
export const normaliseEmail = (value) => String(value ?? '').trim().toLowerCase();

export default { cleanText, cleanLine, escapeHtml, normaliseEmail };
