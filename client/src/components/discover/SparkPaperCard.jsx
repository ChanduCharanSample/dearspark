import { ArrowRight, Feather } from 'lucide-react';
import { formatRelative } from '../../utils/dates.js';
import { ReactionTotal } from './ReactionBar.jsx';
import s from './SparkPaperCard.module.css';

/**
 * One public Spark, resting on warm ivory paper.
 * The card only previews — reading happens in the modal, so the letter's
 * full text never breaks the rhythm of the feed.
 */
export function SparkPaperCard({ spark, onOpen }) {
  if (!spark) return null;

  return (
    <article className={s.card}>
      <header className={s.head}>
        <span className={s.category}>{spark.categoryLabel}</span>
        {spark.publishedAt ? (
          <time className={s.time} dateTime={new Date(spark.publishedAt).toISOString()}>
            {formatRelative(spark.publishedAt)}
          </time>
        ) : null}
      </header>

      <h3 className={s.title}>{spark.title}</h3>

      <p className={s.excerpt}>{spark.content}</p>

      <div className={s.meta}>
        <span className={s.author}>
          <Feather size={13} aria-hidden="true" />
          {spark.authorLabel}
        </span>
        <ReactionTotal reactions={spark.reactions} />
      </div>

      <footer className={s.foot}>
        <button
          type="button"
          className={s.read}
          onClick={() => onOpen?.(spark)}
          aria-label={`Read the full letter: ${spark.title}`}
        >
          Read the full letter
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}

export default SparkPaperCard;
