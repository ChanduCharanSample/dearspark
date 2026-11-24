import { forwardRef, useId } from 'react';
import { cx } from '../../utils/cx.js';
import styles from './Field.module.css';

/**
 * Form primitives with proper labels, hints and error wiring.
 * Every input is keyboard- and screen-reader-friendly by construction.
 */

export function Field({ label, hint, error, required, children, id: providedId, className = '' }) {
  const autoId = useId();
  const id = providedId || autoId;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className={cx(styles.field, error && styles.hasError, className)}>
      {label ? (
        <label className={styles.label} htmlFor={id}>
          {label}
          {required ? <span className={styles.required} aria-hidden="true"> *</span> : null}
        </label>
      ) : null}

      {children({ id, describedBy: [error ? errorId : null, hint && !error ? hintId : null].filter(Boolean).join(' ') || undefined })}

      {error ? (
        <p className={styles.error} id={errorId} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className={styles.hint} id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input(
  { error, invalid, className = '', startIcon: StartIcon = null, ...rest },
  ref,
) {
  return (
    <div className={cx(styles.control, error && styles.controlError, className)}>
      {StartIcon ? <StartIcon size={16} className={styles.icon} aria-hidden="true" /> : null}
      <input
        ref={ref}
        className={cx(styles.input, StartIcon && styles.withIcon, className)}
        aria-invalid={invalid || error ? 'true' : undefined}
        {...rest}
      />
    </div>
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', ...rest }, ref) {
  return (
    <div className={cx(styles.control, styles.controlArea, className)}>
      <textarea ref={ref} className={cx(styles.input, styles.textarea)} {...rest} />
    </div>
  );
});

export const Select = forwardRef(function Select({ className = '', children, ...rest }, ref) {
  return (
    <div className={cx(styles.control, styles.controlSelect, className)}>
      <select ref={ref} className={cx(styles.input, styles.select)} {...rest}>
        {children}
      </select>
      <svg className={styles.caret} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2 4.5L6 8.5L10 4.5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
});

/** A labelled block: label above, children below (for radios/checkboxes). */
export function FieldGroup({ label, hint, error, children, id: providedId }) {
  const autoId = useId();
  const id = providedId || autoId;
  return (
    <fieldset className={cx(styles.group, error && styles.hasError)} aria-describedby={error ? `${id}-error` : undefined}>
      <legend className={styles.label}>{label}</legend>
      {children}
      {error ? (
        <p className={styles.error} id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className={styles.hint}>{hint}</p>
      ) : null}
    </fieldset>
  );
}

export default Field;
