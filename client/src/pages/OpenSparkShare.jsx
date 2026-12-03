import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { openSparkApi } from '../api/index.js';
import { Countdown } from '../components/letters/Countdown.jsx';
import { Envelope } from '../components/letters/Envelope.jsx';
import { useDocumentTitle, useReducedMotionPref } from '../hooks/index.js';

/**
 * Public, unauthenticated private-link letter page: /open-spark/:token
 *
 * Five states (server-authoritative; the client never trusts a countdown):
 *   INVALID_LINK   → “This Spark could not be found.”
 *   REVOKED_LINK   → “This Spark is no longer available.”
 *   WAITING        → sealed envelope + countdown, no content
 *   DELIVERED      → existing envelope-opening experience
 *   ALREADY_OPENED → readable letter + appropriate note
 */
export default function OpenSparkShare() {
  const { token } = useParams();
  const reduced = useReducedMotionPref();
  useDocumentTitle('A Spark for you');

  const [state, setState] = useState('LOADING');
  const [letter, setLetter] = useState(null);
  const [scheduledFor, setScheduledFor] = useState(null);
  const [opened, setOpened] = useState(false);

  const load = useCallback(async () => {
    setState('LOADING');
    try {
      const data = await openSparkApi.get(token);
      if (data.state === 'WAITING') {
        setScheduledFor(data.scheduledFor || null);
        setState('WAITING');
        return;
      }
      setLetter(data.letter || null);
      setState(data.state === 'ALREADY_OPENED' ? 'ALREADY_OPENED' : 'DELIVERED');
    } catch (err) {
      const code = err?.code || err?.error?.code || '';
      setState(code === 'REVOKED_LINK' ? 'REVOKED_LINK' : 'INVALID_LINK');
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const ease = reduced ? 0 : undefined;

  return (
    <div style={styles.page}>
      <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} style={styles.card}>
        {state === 'LOADING' ? <p style={styles.muted}>Gathering your Spark…</p> : null}

        {state === 'INVALID_LINK' ? (
          <Shell>
            <h1 style={styles.h1}>This Spark could not be found.</h1>
            <p style={styles.muted}>The link may be incomplete or mistyped. Check it and try again.</p>
          </Shell>
        ) : null}

        {state === 'REVOKED_LINK' ? (
          <Shell>
            <h1 style={styles.h1}>This Spark is no longer available.</h1>
            <p style={styles.muted}>The sender revoked this private link.</p>
          </Shell>
        ) : null}

        {state === 'WAITING' ? (
          <Shell>
            <div style={styles.env}>
              <Envelope flap="closed" seal="none" size={300} />
            </div>
            <h1 style={styles.h1}>A little more time…</h1>
            <p style={styles.muted}>This Spark is still sealed in time.</p>
            {scheduledFor ? (
              <div style={{ marginTop: 14 }}>
                <Countdown target={scheduledFor} label="Opens in" completeText="Any moment now…" />
              </div>
            ) : null}
          </Shell>
        ) : null}

        {(state === 'DELIVERED' || state === 'ALREADY_OPENED') && letter ? (
          <Shell>
            {state === 'ALREADY_OPENED' ? <p style={styles.muted}>This Spark has already been opened.</p> : null}
            {!opened && state === 'DELIVERED' ? (
              <motion.div style={styles.env} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease }}>
                <Envelope flap="closed" seal="intact" size={300} />
                <button type="button" style={styles.reveal} onClick={() => setOpened(true)}>
                  <Sparkles size={16} aria-hidden="true" /> Open your Spark
                </button>
              </motion.div>
            ) : (
              <article style={styles.letter}>
                <h1 style={styles.letterTitle}>{letter.title || 'Untitled Spark'}</h1>
                {letter.categoryLabel ? <p style={styles.cat}>{letter.categoryLabel}</p> : null}
                <div style={styles.body}>
                  {(letter.content || '').split('\n').map((line, i) =>
                    line.trim() ? <p key={i} style={{ margin: '0 0 0.7em', whiteSpace: 'pre-wrap' }}>{line}</p> : <span key={i} style={{ display: 'block', height: '1.1em' }} aria-hidden="true" />,
                  )}
                </div>
                {letter.signature ? <p style={styles.sign}>— {letter.signature}</p> : null}
              </article>
            )}
          </Shell>
        ) : null}
      </motion.div>
    </div>
  );
}

function Shell({ children }) {
  return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>{children}</div>;
}

const styles = {
  page: { minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 'clamp(24px,5vw,64px)', background: 'var(--bg-void)' },
  card: { width: 'min(640px, 94vw)', borderRadius: 'var(--r-xl)', border: '1px solid var(--line-quiet)', background: 'var(--bg-panel)', padding: 'clamp(28px,5vw,52px)', boxShadow: 'var(--shadow-lg)' },
  env: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, marginBottom: 18 },
  reveal: { display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 22px', borderRadius: 'var(--r-pill)', border: '1px solid var(--line-strong)', background: 'var(--accent)', color: '#3a2a0d', fontFamily: 'var(--font-ui)', fontWeight: 600, cursor: 'pointer' },
  h1: { margin: '0 0 8px', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.4rem,3vw,2rem)', color: 'var(--ink)', letterSpacing: '-0.018em' },
  muted: { margin: 0, color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6, maxWidth: '44ch' },
  letter: { textAlign: 'left', width: '100%', borderRadius: 'var(--r-lg)', border: '1px solid var(--line-quiet)', background: 'var(--paper, #f7f1e3)', color: 'var(--paper-ink, #2b2620)', padding: 'clamp(22px,4vw,40px)' },
  letterTitle: { margin: '0 0 6px', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(1.5rem,3vw,2rem)', color: 'var(--paper-ink, #2b2620)', overflowWrap: 'anywhere' },
  cat: { margin: '0 0 16px', fontSize: '0.66rem', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--paper-muted, #6f6656)' },
  body: { fontFamily: 'var(--font-ui)', fontSize: '0.98rem', lineHeight: 1.78, color: 'var(--paper-ink, #2b2620)' },
  sign: { margin: '18px 0 0', fontFamily: 'var(--font-hand)', fontSize: '1.4rem', textAlign: 'right', color: 'var(--paper-ink, #2b2620)' },
};
