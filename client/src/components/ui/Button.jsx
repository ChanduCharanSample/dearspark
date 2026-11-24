import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cx } from '../../utils/cx.js';
import styles from './Button.module.css';

/**
 * The DearSpark button.
 *
 * variants: primary (gold glow) · ghost · outline · quiet · danger · paper
 * sizes: sm · md · lg
 * `loading` swaps the icon for a spinner and blocks clicks (aria-busy).
 */
export const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    icon: Icon = null,
    iconRight: IconRight = null,
    block = false,
    pulse = false,
    className = '',
    type = 'button',
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        styles.button,
        styles[variant],
        styles[size],
        block && styles.block,
        pulse && styles.pulse,
        loading && styles.loading,
        className,
      )}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
      ) : Icon ? (
        <Icon size={size === 'sm' ? 15 : size === 'lg' ? 19 : 17} aria-hidden="true" />
      ) : null}

      {children ? <span className={styles.label}>{children}</span> : null}

      {!loading && IconRight ? <IconRight size={size === 'sm' ? 15 : 17} aria-hidden="true" /> : null}
    </button>
  );
});

/** A link that looks like a button — keeps real anchor semantics. */
export const ButtonLink = forwardRef(function ButtonLink(
  { children, variant = 'primary', size = 'md', icon: Icon = null, className = '', ...rest },
  ref,
) {
  return (
    <a ref={ref} className={cx(styles.button, styles[variant], styles[size], className)} {...rest}>
      {Icon ? <Icon size={17} aria-hidden="true" /> : null}
      {children ? <span className={styles.label}>{children}</span> : null}
    </a>
  );
});

export default Button;
