/**
 * Tiny class-name joiner (no dependency).  cx('a', cond && 'b') → 'a b'
 */
export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export default cx;
