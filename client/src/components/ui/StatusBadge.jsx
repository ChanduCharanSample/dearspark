import { cx } from '../../utils/cx.js';
import styles from './StatusBadge.module.css';

/**
 * Small status pill used across dashboards, cards and admin tables.
 * tone: draft | scheduled | delivered | opened | archived | neutral
 */
export function StatusBadge({ status, label, tone, className = '' }) {
  const normalisedTone = tone || String(status || 'neutral').toLowerCase();
  const normalisedLabel = label || String(status || '').toLowerCase();

  return (
    <span className={cx(styles.badge, styles[normalisedTone], className)}>
      <span className={styles.dot} aria-hidden="true" />
      {normalisedLabel}
    </span>
  );
}

/** Category / recipient chip. */
export function Chip({ children, className = '', tone = 'quiet', ...rest }) {
  return (
    <span className={cx(styles.chip, styles[`chip_${tone}`], className)} {...rest}>
      {children}
    </span>
  );
}

export default StatusBadge;
