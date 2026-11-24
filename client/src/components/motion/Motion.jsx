import { motion, useReducedMotion } from 'framer-motion';

/**
 * The motion vocabulary of DearSpark — small, reusable, meaningful.
 * Nothing moves unless it communicates something.
 */

const EASE = [0.22, 1, 0.36, 1];

/** Fade + rise into place when scrolled into view. */
export function Reveal({ children, delay = 0, y = 26, duration = 0.7, once = true, className, ...rest }) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className} {...rest}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: '-60px' }}
      transition={{ duration, delay, ease: EASE }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Stagger a list of direct children. */
export function Stagger({ children, className, delay = 0, gap = 0.08, y = 18, ...rest }) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className} {...rest}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-40px' }}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: gap, delayChildren: delay } },
      }}
      {...rest}
    >
      {Array.isArray(children)
        ? children.map((child, i) => (
            <motion.div
              key={i}
              variants={{
                hidden: { opacity: 0, y },
                show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
              }}
            >
              {child}
            </motion.div>
          ))
        : children}
    </motion.div>
  );
}

/** Route-level page transition: soft fade + 12px lift. */
export function PageTransition({ children, className }) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.42, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** Text that reveals word by word — for hero lines. */
export function WordReveal({ text, className, delay = 0, stagger = 0.055, as = 'span' }) {
  const reduced = useReducedMotion();
  const words = String(text).split(' ');
  const MotionTag = motion[as] || motion.span;

  if (reduced) return <span className={className}>{text}</span>;

  return (
    <MotionTag className={className} aria-label={text}>
      {words.map((word, i) => (
        <span key={`${word}-${i}`} style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom' }}>
          <motion.span
            style={{ display: 'inline-block' }}
            initial={{ y: '110%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.8, delay: delay + i * stagger, ease: EASE }}
          >
            {word}
            {i < words.length - 1 ? ' ' : ''}
          </motion.span>
        </span>
      ))}
    </MotionTag>
  );
}

export { EASE };
export default Reveal;
