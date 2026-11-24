import { useRef } from 'react';
import { motion } from 'framer-motion';
import { cx } from '../../utils/cx.js';
import styles from './Tabs.module.css';

/**
 * Pill tabs with a sliding gold indicator (layoutId animation).
 * Controlled: `value` + `onChange(key)`.
 *
 * tabs: [{ key, label, count?, icon?: Icon }]
 */
export function Tabs({ tabs, value, onChange, className = '', ariaLabel = 'Sections' }) {
  const listRef = useRef(null);

  const onKeyDown = (e) => {
    const index = tabs.findIndex((t) => t.key === value);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = e.key === 'ArrowRight' ? (index + 1) % tabs.length : (index - 1 + tabs.length) % tabs.length;
      onChange?.(tabs[next].key);
      listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
    }
  };

  return (
    <div
      ref={listRef}
      className={cx(styles.tabs, className)}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
    >
      {tabs.map((tab) => {
        const active = tab.key === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            className={cx(styles.tab, active && styles.active)}
            onClick={() => onChange?.(tab.key)}
          >
            {active ? (
              <motion.span
                className={styles.indicator}
                layoutId={`tab-indicator-${ariaLabel.replace(/\s/g, '')}`}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className={styles.tabInner}>
              {Icon ? <Icon size={15} aria-hidden="true" /> : null}
              {tab.label}
              {typeof tab.count === 'number' ? <span className={styles.count}>{tab.count}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default Tabs;
