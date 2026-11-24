import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Compass, Home, PenLine } from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { StarField } from '../components/fx/StarField.jsx';
import { useDocumentTitle } from '../hooks/index.js';
import styles from './NotFound.module.css';

/** 404 — even lost words find their way home. */
export default function NotFound() {
  const navigate = useNavigate();
  useDocumentTitle('Lost words');

  return (
    <div className={styles.page}>
      <StarField className={styles.stars} density={0.00017} minStars={80} maxStars={220} />
      <div className={styles.glow} aria-hidden="true" />

      <motion.div
        className={styles.box}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className={styles.code} aria-hidden="true">
          4<span className={styles.envelopeGlyph}>✉</span>4
        </span>
        <h1 className={styles.title}>These words got lost.</h1>
        <p className={styles.body}>
          The page you’re looking for drifted off somewhere — but every other Spark is exactly where it
          should be.
        </p>

        <div className={styles.actions}>
          <Button variant="primary" size="lg" icon={Home} onClick={() => navigate('/')}>
            Back to dear spark
          </Button>
          <Button variant="ghost" size="lg" icon={Compass} onClick={() => navigate('/discover')}>
            Discover Sparks
          </Button>
        </div>

        <p className={styles.writeLine}>
          Or <Link to="/write">write a new Spark</Link> — <PenLine size={13} aria-hidden="true" /> the
          right words are still yours to send.
        </p>
      </motion.div>
    </div>
  );
}
