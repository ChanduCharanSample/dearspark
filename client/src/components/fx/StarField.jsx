import { memo, useEffect, useMemo, useRef } from 'react';
import { useReducedMotionPref } from '../../hooks/index.js';
import styles from './StarField.module.css';

/**
 * StarField — a canvas night sky.
 *
 * Performance rules:
 *  - one canvas, one rAF loop, cancelled on unmount
 *  - DPR capped at 2, star count scales with viewport area
 *  - stars are pre-generated; no allocation inside the loop
 *  - `prefers-reduced-motion` → painted once, no animation
 *  - pauses automatically while the tab is hidden
 */
export const StarField = memo(function StarField({
  density = 0.00016,
  minStars = 60,
  maxStars = 220,
  twinkle = true,
  drift = true,
  className = '',
  opacity = 1,
}) {
  const canvasRef = useRef(null);
  const reduced = useReducedMotionPref();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let raf = 0;
    let stars = [];
    let width = 0;
    let height = 0;

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(maxStars, Math.max(minStars, Math.round(width * height * density)));
      stars = new Array(count).fill(0).map(() => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.3 + 0.3,
        base: Math.random() * 0.55 + 0.25,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.012 + 0.004,
        hue: Math.random() > 0.82 ? 'rgba(243, 208, 160,' : 'rgba(226, 232, 255,',
      }));
    };

    const paint = (t) => {
      ctx.clearRect(0, 0, width, height);
      for (const star of stars) {
        const alpha = twinkle && !reduced
          ? star.base + Math.sin(t * star.speed + star.phase) * 0.35
          : star.base;
        ctx.beginPath();
        ctx.fillStyle = `${star.hue}${Math.max(0.08, Math.min(1, alpha))})`;
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();

        if (drift && !reduced) {
          star.y += star.speed * 12;
          if (star.y > height + 2) {
            star.y = -2;
            star.x = Math.random() * width;
          }
        }
      }
    };

    const loop = (t) => {
      paint(t);
      raf = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!reduced && !raf) {
        raf = requestAnimationFrame(loop);
      }
    };

    const onResize = () => {
      build();
      if (reduced) paint(0);
    };

    build();
    if (reduced) {
      paint(0);
    } else {
      raf = requestAnimationFrame(loop);
    }

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [density, minStars, maxStars, twinkle, drift, reduced]);

  const style = useMemo(() => ({ opacity }), [opacity]);

  return <canvas ref={canvasRef} className={`${styles.canvas} ${className}`} style={style} aria-hidden="true" />;
});

export default StarField;
