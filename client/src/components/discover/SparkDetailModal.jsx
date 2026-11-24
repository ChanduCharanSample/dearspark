import { Feather, Flag } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { Spinner } from '../ui/Feedback.jsx';
import { ReactionBar } from './ReactionBar.jsx';
import { formatDateTime } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import s from './SparkDetailModal.module.css';

/**
 * The reading room: the full letter on paper, its reactions, and a way
 * to quietly flag it. Deep-linked — opening it updates the URL so a
 * Spark can be shared or revisited.
 */
export function SparkDetailModal({ spark, loading = false, open, onClose, onReact, onReport }) {
  const isLoading = loading && !spark;
  const title = isLoading ? 'Opening this Spark…' : spark?.title || 'This Spark';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={title}
      description={spark ? `${spark.categoryLabel} · written by ${spark.authorLabel}` : undefined}
      footer={
        spark ? (
          <>
            <Button variant="quiet" icon={Flag} onClick={onReport}>
              Report
            </Button>
            <Button onClick={onClose}>Close</Button>
          </>
        ) : null
      }
    >
      {isLoading ? (
        <div className={s.loading}>
          <Spinner size={22} label="Opening this Spark" />
          <p className={s.loadingText}>Reaching into time…</p>
        </div>
      ) : spark ? (
        <>
          <article className={s.sheet}>
            <div className={s.meta}>
              <span className={s.author}>
                <Feather size={13} aria-hidden="true" />
                {spark.authorLabel}
              </span>
              {spark.publishedAt ? (
                <time className={s.date} dateTime={new Date(spark.publishedAt).toISOString()}>
                  {formatDateTime(spark.publishedAt)}
                </time>
              ) : null}
            </div>

            <div className={cx('letter-prose', s.prose)}>{spark.content}</div>

            {spark.signature ? <p className={s.signature}>{spark.signature}</p> : null}
          </article>

          <section className={s.reactions} aria-label="Reactions">
            <p className={s.reactionsLabel}>Did this Spark reach you?</p>
            <ReactionBar reactions={spark.reactions} onReact={onReact} label="React to this Spark" />
          </section>
        </>
      ) : null}
    </Modal>
  );
}

export default SparkDetailModal;
