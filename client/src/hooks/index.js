import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Live countdown to an absolute date, ticking once per second — and only
 * re-rendering the component that owns it. Uses an interval that pauses when
 * the document is hidden, so background tabs cost nothing.
 *
 * @param {string|Date|number|null} target
 * @returns {{days:number,hours:number,minutes:number,seconds:number,totalMs:number,past:boolean,complete:boolean}}
 */
export function useCountdown(target) {
  const targetMs = useMemo(() => {
    if (!target) return null;
    const ms = new Date(target).getTime();
    return Number.isNaN(ms) ? null : ms;
  }, [target]);

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (targetMs === null) return undefined;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [targetMs]);

  if (targetMs === null) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0, past: false, complete: false };
  }

  const totalMs = Math.max(0, targetMs - now);
  const totalSeconds = Math.floor(totalMs / 1000);

  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalMs,
    past: totalMs <= 0,
    complete: totalMs <= 0,
  };
}

/** Debounce any value (search inputs, autosave). */
export function useDebouncedValue(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/** Set document.title with a consistent brand suffix. */
export function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} · DearSpark` : 'DearSpark — Some words are too important for today.';
    return () => {
      document.title = previous;
    };
  }, [title]);
}

/** prefers-reduced-motion, reactive. */
export function useReducedMotionPref() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}

/** Media query hook for intentional responsive behaviour. */
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const handler = (e) => setMatches(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [query]);
  return matches;
}

/** Interval that cleans up and pauses while hidden. */
export function useInterval(callback, delay) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  }, [callback]);

  useEffect(() => {
    if (delay === null || delay === undefined) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') saved.current();
    }, delay);
    return () => clearInterval(id);
  }, [delay]);
}
