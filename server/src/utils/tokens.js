import crypto from 'node:crypto';

/**
 * Token helpers.
 *
 * Rule #1 of DearSpark security: the raw token only ever exists inside the
 * email we send. What we persist is a SHA-256 digest, so a database leak can
 * never be replayed as a working verification / reset / open link.
 */

/** 48 bytes of CSPRNG entropy, URL-safe. */
export const generateToken = () => crypto.randomBytes(48).toString('base64url');

/** One-way digest used for every persisted token. */
export const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

/** Constant time comparison for two hex digests. */
export const safeEquals = (a, b) => {
  const bufA = Buffer.from(String(a ?? ''));
  const bufB = Buffer.from(String(b ?? ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/** Verify a raw token against a stored digest in constant time. */
export const verifyToken = (rawToken, storedHash) => {
  if (!rawToken || !storedHash) return false;
  return safeEquals(hashToken(rawToken), storedHash);
};

/** Hash used for guest/IP level abuse guards (never reversible). */
export const hashIdentifier = (value) =>
  crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 32);

export default { generateToken, hashToken, verifyToken, safeEquals, hashIdentifier };
