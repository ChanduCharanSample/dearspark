import { useCountdown } from '../../hooks/index.js';
import { pad2 } from '../../utils/dates.js';
import styles from './Countdown.module.css';

/**
 * Live countdown — "12 Days 04 Hours 18 Minutes".
 *
 * Ticks once per second via useCountdown (pauses while the tab is hidden)
 * and formats in place, so only this tiny component ever re-renders.
 *
 * Props:
 *  - target: ISO date
 *  - compact: shows D/H/M/S boxes (default)
 *  - inline: single line of text
 *  - label: line above the numbers
 */
export function Countdown({ target, compact = true, inline = false, label, completeText = 'The moment has arrived.' }) {
  const { days, hours, minutes, seconds, complete, past } = useCountdown(target);

  if (!target) return null;

  if (complete || past) {
    return (
      <div className={styles.wrap}>
        {label ? <span className={styles.label}>{label}</span> : null}
        <span className={styles.complete} role="status">
          {completeText}
        </span>
      </div>
    );
  }

  const unit = (value, name) => (
    <span className={styles.unit} key={name}>
      <strong>{pad2(value)}</strong>
      <small>{name}</small>
    </span>
  );

  if (inline) {
    return (
      <span className={styles.inline} aria-label={`${days} days ${hours} hours ${minutes} minutes remaining`}>
        {days > 0 ? `${days}d ` : ''}
        {pad2(hours)}h {pad2(minutes)}m {days === 0 ? `${pad2(seconds)}s` : ''}
      </span>
    );
  }

  return (
    <div className={styles.wrap} role="timer" aria-label={`Arrives in ${days} days, ${hours} hours`}>
      {label ? <span className={styles.label}>{label}</span> : null}
      <div className={compact ? styles.compact : styles.grid}>
        {unit(days, days === 1 ? 'Day' : 'Days')}
        {unit(hours, 'Hours')}
        {unit(minutes, 'Minutes')}
        {unit(seconds, 'Seconds')}
      </div>
    </div>
  );
}

export default Countdown;
