import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Clock, Feather, Gift, MailOpen, Archive, Users, User, Globe, PenLine } from 'lucide-react';
import { STATUS, CATEGORY_MAP } from '../../utils/constants.js';
import { formatDate, formatRelative } from '../../utils/dates.js';
import { StatusBadge, Chip } from '../ui/StatusBadge.jsx';
import { Countdown } from './Countdown.jsx';
import styles from './LetterCard.module.css';

const RECIPIENT_ICON = {
  SELF: User,
  PERSON: Users,
  ANONYMOUS: Feather,
  PUBLIC: Globe,
};

/**
 * A Spark in the author's list.
 * Shows countdown for scheduled letters, arrival state for delivered ones.
 */
export function LetterCard({ letter, index = 0, footer = null }) {
  const status = STATUS[letter.status] || STATUS.DRAFT;
  const category = CATEGORY_MAP[letter.category];
  const RecipientIcon = RECIPIENT_ICON[letter.recipientType] || PenLine;
  const isWaiting = letter.status === 'SCHEDULED';
  const hasArrived = letter.status === 'DELIVERED' || letter.status === 'OPENED';

  return (
    <motion.article
      className={styles.card}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: Math.min(index * 0.05, 0.3), ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -4 }}
    >
      <header className={styles.head}>
        <div className={styles.chips}>
          <Chip tone="gold">{category?.label || letter.category}</Chip>
          {letter.isPublic ? <Chip tone="peach">Public</Chip> : null}
          {letter.isAnonymous && !letter.isPublic ? <Chip>Anonymous</Chip> : null}
        </div>
        <StatusBadge status={letter.status} label={status.label} />
      </header>

      <h3 className={styles.title}>
        <Link to={`/sparks/${letter.id}`}>{letter.title || 'Untitled Spark'}</Link>
      </h3>

      {letter.excerpt ? <p className={styles.excerpt}>{letter.excerpt}…</p> : null}

      <div className={styles.meta}>
        <span className={styles.metaItem} title={letter.recipientType}>
          <RecipientIcon size={14} aria-hidden="true" />
          {letter.recipientName || (letter.recipientType === 'SELF' ? 'Future me' : letter.recipientType === 'PUBLIC' ? 'The discover world' : letter.recipientType === 'ANONYMOUS' ? 'No addressee' : letter.recipientType)}
        </span>

        {letter.createdAt ? (
          <span className={styles.metaItem}>
            <PenLine size={14} aria-hidden="true" />
            Written {formatRelative(letter.createdAt)}
          </span>
        ) : null}
      </div>

      {isWaiting && letter.scheduledFor ? (
        <div className={styles.waiting}>
          <span className={styles.waitingLabel}>
            <Clock size={13} aria-hidden="true" /> Arrives {formatDate(letter.scheduledFor)}
          </span>
          <Countdown target={letter.scheduledFor} compact />
        </div>
      ) : null}

      {hasArrived ? (
        <div className={styles.arrived}>
          <span className={styles.arrivedLabel}>
            {letter.status === 'OPENED' ? <MailOpen size={13} /> : <Gift size={13} />}
            {letter.status === 'OPENED'
              ? `Opened ${formatRelative(letter.openedAt)}`
              : `Delivered ${formatRelative(letter.deliveredAt)}`}
          </span>
        </div>
      ) : null}

      {letter.status === 'DRAFT' ? (
        <div className={styles.draftNote}>
          <Archive size={13} aria-hidden="true" /> Not sealed yet
        </div>
      ) : null}

      <footer className={styles.foot}>
        <Link to={`/sparks/${letter.id}`} className={styles.open}>
          {letter.status === 'DRAFT' ? 'Continue writing' : 'View Spark'} →
        </Link>
        {letter.reactionTotal > 0 ? (
          <span className={styles.reactions} title="Reactions from readers">
            ✨ {letter.reactionTotal}
          </span>
        ) : null}
      </footer>

      {footer}
    </motion.article>
  );
}

export default LetterCard;
