import { cx } from '../../utils/cx.js';
import styles from './Avatar.module.css';

const PALETTES = {
  gold: ['#e8c07a', '#c99a52'],
  peach: ['#f3b28a', '#dd8f66'],
  rose: ['#e6979a', '#c97174'],
  sky: ['#8fb6e8', '#6791c6'],
  sage: ['#93c4a8', '#6ba487'],
  violet: ['#b3a1e0', '#8f7bc4'],
};

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

/**
 * Avatar with graceful fallbacks: image → initials on a brand gradient.
 * `palette` picks one of the DearSpark tones (never random rainbow).
 */
export function Avatar({ name = '', src = '', palette = 'gold', size = 40, className = '' }) {
  const [from, to] = PALETTES[palette] || PALETTES.gold;

  if (src) {
    return (
      <img
        className={cx(styles.avatar, className)}
        src={src}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        loading="lazy"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
    );
  }

  return (
    <span
      className={cx(styles.avatar, styles.initials, className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, size * 0.36),
        background: `linear-gradient(135deg, ${from}, ${to})`,
      }}
      aria-hidden="true"
    >
      {initials(name) || '✦'}
    </span>
  );
}

export default Avatar;
