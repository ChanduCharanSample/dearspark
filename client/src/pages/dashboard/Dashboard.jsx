import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  FileText,
  Ghost,
  Inbox,
  Mail,
  MailOpen,
  PenLine,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { lettersApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useDocumentTitle } from '../../hooks/index.js';
import { STATUS } from '../../utils/constants.js';
import { formatDate, formatRelative } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, SkeletonCard } from '../../components/ui/Feedback.jsx';
import { Countdown } from '../../components/letters/Countdown.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import styles from './Dashboard.module.css';

const GREETINGS = [
  { until: 12, text: 'Good morning' },
  { until: 18, text: 'Good afternoon' },
  { until: 24, text: 'Good evening' },
];

function greetingFor(hour) {
  return (GREETINGS.find((slot) => hour < slot.until) || GREETINGS[2]).text;
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  useDocumentTitle('Overview');

  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [overview, setOverview] = useState(null);
  const [inbox, setInbox] = useState([]);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const [nextOverview, inboxPage, recentPage] = await Promise.all([
          lettersApi.overview(),
          lettersApi.list({ view: 'inbox', unread: 'true', limit: 3 }),
          lettersApi.list({ view: 'sent', limit: 4 }),
        ]);
        if (cancelled) return;
        setOverview(nextOverview);
        setInbox(inboxPage?.items || []);
        setRecent(recentPage?.items || []);
      } catch (err) {
        if (cancelled) return;
        setError(toApiError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => setReloadKey((key) => key + 1), []);
  const writeSpark = useCallback(() => navigate('/write'), [navigate]);

  const firstName = (user?.name || '').trim().split(/\s+/)[0];
  const greeting = greetingFor(new Date().getHours());
  const needsVerification = user && user.isEmailVerified === false;

  const stats = overview
    ? [
        { label: 'Total Sparks', value: overview.total, meta: 'written so far', icon: Mail },
        { label: 'Scheduled', value: overview.scheduled, meta: 'waiting in time', icon: Clock },
        { label: 'Delivered', value: overview.delivered, meta: 'arrived safely', icon: Send },
        { label: 'Opened', value: overview.opened, meta: 'read to the last word', icon: MailOpen },
        { label: 'Drafts', value: overview.drafts, meta: 'not sealed yet', icon: FileText },
        { label: 'Anonymous', value: overview.anonymous, meta: 'no name attached', icon: Ghost },
      ]
    : [];

  const nextArrival = overview?.nextArrival || null;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroText}>
          <p className="eyebrow">Your desk</p>
          <h1 className={styles.greeting}>
            {greeting}
            {firstName ? `, ${firstName}` : ''}.
          </h1>
          <p className={styles.heroSub}>
            Some words are too important for today. Seal one away and let time carry it.
          </p>
        </div>
        <Button icon={PenLine} onClick={writeSpark}>
          Write a Spark
        </Button>
      </header>

      {needsVerification ? (
        <section className={styles.verify} role="note" aria-labelledby="verify-title">
          <span className={styles.verifyIcon} aria-hidden="true">
            <ShieldCheck size={20} />
          </span>
          <div className={styles.verifyBody}>
            <h2 className={styles.verifyTitle} id="verify-title">
              One small step: confirm your email
            </h2>
            <p className={styles.verifyText}>
              Sealing a Spark means we can vouch that it is really you. Confirm your address once and
              every word after that is ready to fly.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate('/verify-email')}>
            Verify now
          </Button>
        </section>
      ) : null}

      {loading ? (
        <>
          <div className="stat-grid" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} lines={1} />
            ))}
          </div>
          <div className={styles.skeletonRow} aria-hidden="true">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
          <span className="sr-only" role="status">
            Gathering your Sparks…
          </span>
        </>
      ) : error ? (
        <EmptyState
          tone="error"
          title="We couldn’t gather your Sparks."
          message={error.message}
          action={
            <Button variant="primary" onClick={retry}>
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <section aria-labelledby="glance-title">
            <h2 className="sr-only" id="glance-title">
              Your Sparks at a glance
            </h2>
            <div className="stat-grid">
              {stats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div className="stat" key={stat.label}>
                    <div className={styles.statTop}>
                      <div className="stat__label">{stat.label}</div>
                      <span className={styles.statIcon} aria-hidden="true">
                        <Icon size={15} />
                      </span>
                    </div>
                    <div className="stat__value">{stat.value}</div>
                    <div className="stat__meta">{stat.meta}</div>
                  </div>
                );
              })}
            </div>
          </section>

          <Reveal>
            <section className={cx('panel', styles.arrival)} aria-labelledby="arrival-title">
              {nextArrival ? (
                <>
                  <div className={styles.arrivalHead}>
                    <div>
                      <p className="eyebrow">Next arrival</p>
                      <h2 className={styles.arrivalTitle} id="arrival-title">
                        {nextArrival.title || 'Untitled Spark'}
                      </h2>
                    </div>
                    <Link className={styles.pillGhost} to={`/sparks/${nextArrival.id}`}>
                      View Spark
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>

                  <div className={styles.arrivalCountdown}>
                    <Countdown target={nextArrival.scheduledFor} label="Your Spark will arrive on" />
                    <p className={styles.arrivalDate}>{formatDate(nextArrival.scheduledFor)}</p>
                  </div>
                </>
              ) : (
                <div className={styles.arrivalEmpty}>
                  <Sparkles size={22} aria-hidden="true" />
                  <div>
                    <h2 className={styles.arrivalTitle} id="arrival-title">
                      Nothing is waiting in time yet.
                    </h2>
                    <p className={styles.arrivalEmptyText}>
                      Seal a Spark for a moment down the road and this panel will start keeping time
                      for you.
                    </p>
                  </div>
                  <Button icon={PenLine} onClick={writeSpark}>
                    Write a Spark
                  </Button>
                </div>
              )}
            </section>
          </Reveal>

          <Reveal delay={0.04}>
            <section className={cx('panel', styles.timelinePanel)} aria-labelledby="timeline-title">
              <div className={styles.panelHead}>
                <div>
                  <p className="eyebrow">Memory timeline</p>
                  <h2 className={styles.panelTitle} id="timeline-title">
                    The last few Sparks you let go
                  </h2>
                </div>
                <Link className={styles.seeAll} to="/dashboard/sparks">
                  All my Sparks
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>

              {recent.length > 0 ? (
                <ol className={styles.timeline}>
                  {recent.map((item) => {
                    const meta = STATUS[item.status] || { label: item.status };
                    return (
                      <li className={styles.timelineItem} key={item.id}>
                        <span
                          className={cx(styles.timelineDot, styles[`dot${item.status}`])}
                          aria-hidden="true"
                        />
                        <div className={styles.timelineBody}>
                          <Link className={styles.timelineTitle} to={`/sparks/${item.id}`}>
                            {item.title || 'Untitled Spark'}
                          </Link>
                          <p className={styles.timelineMeta}>
                            {meta.label}
                            {item.scheduledFor ? ` · ${formatDate(item.scheduledFor)}` : ''}
                          </p>
                        </div>
                        <span className={styles.timelineWhen}>
                          {formatRelative(item.createdAt || item.scheduledFor)}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className={styles.timelineEmpty}>
                  Your timeline begins with the first Spark you write. Nothing is in a hurry.
                </p>
              )}
            </section>
          </Reveal>

          <Reveal delay={0.05}>
            <section className={cx('panel', styles.inboxPanel)} aria-labelledby="inbox-title">
              <div className={styles.panelHead}>
                <div>
                  <p className="eyebrow">Landed in your inbox</p>
                  <h2 className={styles.panelTitle} id="inbox-title">
                    {inbox.length > 0 ? 'Still unopened' : 'Nothing unopened'}
                  </h2>
                </div>
                <Link className={styles.seeAll} to="/dashboard/received">
                  See all received
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>

              {inbox.length > 0 ? (
                <ul className={styles.rows} aria-live="polite">
                  {inbox.map((item) => (
                    <li className={styles.row} key={item.id}>
                      <span
                        className={cx(styles.rowDot, item.isNew && styles.rowDotNew)}
                        aria-hidden="true"
                      />
                      <div className={styles.rowBody}>
                        <p className={styles.rowTitle}>{item.title || 'Untitled Spark'}</p>
                        <p className={styles.rowMeta}>
                          <span>{item.fromLabel || 'Someone who thought of you'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelative(item.deliveredAt)}</span>
                        </p>
                      </div>
                      <Link className={styles.rowCta} to={`/open/${item.id}`}>
                        Open Spark
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={Inbox}
                  title="No Sparks have arrived yet."
                  message="The ones written for you are on their way — they will appear here the moment they land."
                  action={
                    <Link className={styles.pillGhost} to="/discover">
                      <Sparkles size={15} aria-hidden="true" />
                      Discover Sparks
                    </Link>
                  }
                />
              )}
            </section>
          </Reveal>
        </>
      )}
    </div>
  );
}
