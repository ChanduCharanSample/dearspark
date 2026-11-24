import { REACTIONS } from '../../utils/constants.js';
import { cx } from '../../utils/cx.js';
import s from './ReactionBar.module.css';

/**
 * The emotional row: four gentle reactions, never a scoreboard.
 *
 * Interactive by default (`onReact`), or passive (`onReact` omitted) for
 * feed cards where the full interaction lives inside the reading modal.
 */
export function ReactionBar({ reactions, onReact, label = 'Leave a reaction' }) {
  const counts = reactions?.counts || {};
  const viewer = reactions?.viewerReaction || null;
  const interactive = typeof onReact === 'function';

  return (
    <div className={s.bar} role={interactive ? 'group' : undefined} aria-label={interactive ? label : undefined}>
      {REACTIONS.map((type) => {
        const active = viewer === type.key;
        const count = Number(counts[type.key]) || 0;

        const inner = (
          <>
            <span className={s.emoji} aria-hidden="true">
              {type.emoji}
            </span>
            <span className={s.name}>{type.label}</span>
            <span className={cx(s.count, count === 0 && s.countZero)}>{count}</span>
          </>
        );

        if (!interactive) {
          return (
            <span key={type.key} className={cx(s.chip, active && s.active)} title={type.label}>
              {inner}
            </span>
          );
        }

        return (
          <button
            key={type.key}
            type="button"
            className={cx(s.chip, s.action, active && s.active)}
            aria-pressed={active}
            title={active ? `Remove your ${type.label.toLowerCase()} reaction` : type.label}
            onClick={() => onReact(type.key)}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}

/** One-line total, used on compact surfaces. */
export function ReactionTotal({ reactions, className = '' }) {
  const total = Number(reactions?.total) || 0;
  return (
    <span className={cx(s.total, className)}>
      <span aria-hidden="true">❤️</span>
      <span>{total}</span>
      <span className={s.totalWord}>{total === 1 ? 'heart' : 'hearts'} from strangers</span>
    </span>
  );
}

export default ReactionBar;
