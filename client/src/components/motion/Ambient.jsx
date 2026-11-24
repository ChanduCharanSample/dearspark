import { useEffect, useRef } from 'react';
import { useReducedMotionPref } from '../../hooks/index.js';
import s from './Ambient.module.css';

/** A 2px gold thread across the top of the page, tied to scroll. */
export function ScrollProgress() {
  const barRef = useRef(null);
  const reduced = useReducedMotionPref();

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${value})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  if (reduced) return null;

  return (
    <div className={s.progressTrack} aria-hidden="true">
      <div ref={barRef} className={s.progressBar} />
    </div>
  );
}

/**
 * A warm light that follows the pointer. Additive only — the native
 * cursor is never hidden, and touch/reduced-motion users never see it.
 */
export function CursorGlow() {
  const glowRef = useRef(null);
  const reduced = useReducedMotionPref();

  useEffect(() => {
    if (reduced) return undefined;
    if (!window.matchMedia('(pointer: fine)').matches) return undefined;
    const glow = glowRef.current;
    if (!glow) return undefined;

    let visible = false;
    const onMove = (event) => {
      if (!visible) {
        visible = true;
        glow.style.opacity = '1';
      }
      glow.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
    };
    const onLeave = () => {
      visible = false;
      glow.style.opacity = '0';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [reduced]);

  if (reduced) return null;

  return <div ref={glowRef} className={s.cursorGlow} aria-hidden="true" />;
}

export default ScrollProgress;
