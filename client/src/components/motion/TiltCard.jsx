import { useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { cx } from '../../utils/cx.js';
import s from './TiltCard.module.css';

/**
 * TiltCard — a small, restrained 3D tilt with a light sheen.
 * Pointer-only; touch and reduced-motion users get a plain card.
 */
export function TiltCard({ children, className, max = 5, as: Tag = 'div', ...rest }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();

  const onPointerMove = (event) => {
    if (reduced || event.pointerType === 'touch' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    ref.current.style.setProperty('--tilt-x', `${(-py * max).toFixed(2)}deg`);
    ref.current.style.setProperty('--tilt-y', `${(px * max).toFixed(2)}deg`);
    ref.current.style.setProperty('--sheen-x', `${((px + 0.5) * 100).toFixed(1)}%`);
    ref.current.style.setProperty('--sheen-y', `${((py + 0.5) * 100).toFixed(1)}%`);
  };

  const onPointerLeave = () => {
    if (!ref.current) return;
    ref.current.style.setProperty('--tilt-x', '0deg');
    ref.current.style.setProperty('--tilt-y', '0deg');
  };

  return (
    <Tag
      ref={ref}
      className={cx(s.tilt, className)}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      {...rest}
    >
      {children}
      <span className={s.sheen} aria-hidden="true" />
    </Tag>
  );
}

export default TiltCard;
