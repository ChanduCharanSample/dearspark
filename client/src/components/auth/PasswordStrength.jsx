import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { passwordStrength } from '../../utils/validation.js';
import { cx } from '../../utils/cx.js';
import styles from './PasswordStrength.module.css';

const TONES = ['transparent', 'var(--rose)', 'var(--peach)', 'var(--sky)', 'var(--sage)'];

/**
 * The DearSpark password meter: a four-segment bar, a living label, and a
 * checklist that updates as you type. Shared by registration and password
 * changes so both speak the same language about strength.
 *
 * Pass `confirmPassword` to include the "both passwords match" rule.
 */
export function PasswordStrength({ password = '', confirmPassword = null, showRules = true, className = '' }) {
  const { score, label, hint } = passwordStrength(password);
  const tone = TONES[score] || TONES[0];

  const rules = [
    { key: 'length', label: 'At least 8 characters', ok: password.length >= 8 },
    { key: 'letter', label: 'Contains a letter', ok: /[A-Za-z]/.test(password) },
    { key: 'number', label: 'Contains a number', ok: /\d/.test(password) },
  ];

  if (confirmPassword !== null && confirmPassword !== undefined) {
    rules.push({
      key: 'match',
      label: 'Both passwords match',
      ok: password.length > 0 && password === confirmPassword,
    });
  }

  return (
    <div className={cx(styles.meter, className)}>
      <div className={styles.segments} aria-hidden="true">
        {[1, 2, 3, 4].map((seg) => (
          <span key={seg} className={styles.segment}>
            <motion.span
              className={styles.fill}
              style={{ background: tone }}
              initial={false}
              animate={{ width: seg <= score ? '100%' : '0%' }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            />
          </span>
        ))}
      </div>

      <p className={styles.meta} role="status">
        <span className={styles.label} style={{ color: score > 0 ? tone : 'var(--muted-2)' }}>
          {label || 'Not started'}
        </span>
        <span className={styles.hint}>{hint}</span>
      </p>

      {showRules ? (
        <ul className={styles.rules}>
          {rules.map((rule) => (
            <li key={rule.key} className={cx(styles.rule, rule.ok && styles.ruleOk)}>
              <span className={styles.ruleIcon} aria-hidden="true">
                {rule.ok ? <Check size={12} /> : <X size={12} />}
              </span>
              {rule.label}
              <span className="sr-only">{rule.ok ? ' — met' : ' — not met yet'}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default PasswordStrength;
