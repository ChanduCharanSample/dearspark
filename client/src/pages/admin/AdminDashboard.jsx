import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Flag,
  Heart,
  Inbox,
  Mail,
  RefreshCw,
  Send,
  Settings as SettingsIcon,
  BarChart3,
  Users,
} from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { Avatar } from '../../components/ui/Avatar.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { Chip, StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { Stagger } from '../../components/motion/Motion.jsx';
import { formatDateShort, formatRelative } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import styles from './admin.module.css';

/** Turn an API error into copy that a tired administrator can act on. */
function errorCopy(info) {
  if (info.status === 403) {
    return {
      title: 'Administrators only',
      message: 'Your account does not have access to the DearSpark control centre.',
    };
  }
  return {
    title: 'We couldn’t load the dashboard',
    message: info.message,
  };
}

/** Small hand-rolled bar sparkline — no chart library, just the payload. */
function SparkBars({ points }) {
  if (!points.length) return null;

  const max = Math.max(...points.map((p) => p.count), 1);
  const gap = 4;
  const width = (100 - gap * (points.length - 1)) / points.length;
  const total = points.reduce((sum, p) => sum + p.count, 0);

  return (
    <div className={styles.sparkWrap}>
      <svg
        className={styles.spark}
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Sparks written by category in the last 30 days: ${points
          .map((p) => `${p.label} ${p.count}`)
          .join(', ')}.`}
      >
        {points.map((point, i) => {
          const height = Math.max(3, (point.count / max) * 36);
          return (
            <rect
              key={point.key}
              x={i * (width + gap)}
              y={40 - height}
              width={width}
              height={height}
              rx={1.4}
              fill="var(--gold)"
              fillOpacity={0.72}
            />
          );
        })}
      </svg>
      <div className={styles.sparkAxis}>
        <span>{points[0].label} leads · last 30 days</span>
        <span>{total.toLocaleString()} Sparks</span>
      </div>
    </div>
  );
}

function Bar({ label, value, max, count, tone = '' }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className={styles.barRow}>
      <span className={styles.barLabel}>{label}</span>
      <span className={styles.barTrack}>
        <span className={cx(styles.barFill, tone)} style={{ width: `${pct}%` }} />
      </span>
      <span className={styles.barCount}>{count}</span>
    </div>
  );
}

const QUICK_LINKS = [
  { to: '/admin/users', icon: Users, title: 'People', desc: 'Accounts & access' },
  { to: '/admin/letters', icon: Mail, title: 'Sparks', desc: 'Moderate content' },
  { to: '/admin/reports', icon: Flag, title: 'Reports', desc: 'Review the queue' },
  { to: '/admin/analytics', icon: BarChart3, title: 'Analytics', desc: 'Trends over time' },
  { to: '/admin/settings', icon: SettingsIcon, title: 'Settings', desc: 'Platform switches' },
];

export function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await adminApi.dashboard();
      setData(payload);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingBlock}>
          <Skeleton width="260px" height={28} />
          <div className="stat-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={116} radius={20} />
            ))}
          </div>
          <div className={styles.grid2}>
            <div className={styles.skelPanel}>
              <Skeleton width="55%" height={16} />
              <Skeleton width="90%" height={12} />
              <Skeleton width="76%" height={12} />
              <Skeleton width="64%" height={12} />
            </div>
            <div className={styles.skelPanel}>
              <Skeleton width="48%" height={16} />
              <Skeleton width="84%" height={12} />
              <Skeleton width="70%" height={12} />
              <Skeleton width="58%" height={12} />
            </div>
          </div>
          <span className="sr-only" role="status">
            Loading the control centre dashboard
          </span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    const copy = errorCopy(error);
    return (
      <div className={styles.page}>
        <EmptyState
          icon={Inbox}
          tone="error"
          title={copy.title}
          message={copy.message}
          action={
            <Button icon={RefreshCw} onClick={load}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const { users, letters, reports, reactions, popularCategories, recentUsers, dueSoon, generatedAt } = data;

  const kpis = [
    {
      key: 'people',
      label: 'People',
      value: users.total.toLocaleString(),
      foot: `${users.newLast7Days} joined this week`,
      meta: `${users.active} active · ${users.verified} verified`,
      icon: Users,
      to: '/admin/users',
    },
    {
      key: 'sparks',
      label: 'Sparks sealed',
      value: letters.total.toLocaleString(),
      foot: `${letters.newLast7Days} written this week`,
      meta: `${letters.scheduled} waiting to be delivered`,
      icon: Mail,
      to: '/admin/letters',
    },
    {
      key: 'delivery',
      label: 'Delivery rate',
      value: letters.deliveryRate === null ? '—' : `${letters.deliveryRate}%`,
      foot: `${letters.delivered} delivered or opened`,
      meta: `${letters.drafts} still in drafts`,
      icon: Send,
      to: '/admin/letters',
    },
    {
      key: 'open',
      label: 'Open rate',
      value: letters.openRate === null ? '—' : `${letters.openRate}%`,
      foot: `${letters.opened} opened once delivered`,
      meta: `${letters.archived} archived`,
      icon: Inbox,
      to: '/admin/letters',
    },
    {
      key: 'reports',
      label: 'Open reports',
      value: reports.pending.toLocaleString(),
      foot: reports.pending > 0 ? 'Waiting for a decision' : 'Queue is clear',
      meta: `${reports.total} reported all time`,
      icon: Flag,
      to: '/admin/reports',
    },
    {
      key: 'reactions',
      label: 'Reactions',
      value: reactions.total.toLocaleString(),
      foot: 'Left on public Sparks',
      meta: 'Every one of them is someone paying attention',
      icon: Heart,
      to: '/admin/analytics',
    },
  ];

  const maxCategory = popularCategories.length ? popularCategories[0].count : 1;
  const healthMax = Math.max(users.total, 1);

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.pageHeadText}>
          <span className="eyebrow">Overview</span>
          <h1 className={styles.pageTitle}>The platform at a glance</h1>
          <p className={styles.pageDesc}>
            Everything moving through DearSpark right now — people, Sparks, delivery health and the work
            waiting for you.
          </p>
        </div>
        <div className={styles.headActions}>
          <span className={styles.sectionNote} role="status">
            Updated {formatRelative(generatedAt)}
          </span>
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={load}>
            Refresh
          </Button>
        </div>
      </header>

      <Stagger className="stat-grid">
        {kpis.map((kpi) => {
          const body = (
            <>
              <div className={styles.statHead}>
                <span className="stat__label">{kpi.label}</span>
                <span className={styles.statIcon} aria-hidden="true">
                  <kpi.icon size={16} />
                </span>
              </div>
              <p className="stat__value">{kpi.value}</p>
              <p className={styles.statFoot}>
                <span className={styles.statAccent}>{kpi.foot}</span>
              </p>
              <p className="stat__meta">{kpi.meta}</p>
            </>
          );

          return (
            <Link key={kpi.key} to={kpi.to} className={cx('stat', styles.statLink)}>
              {body}
            </Link>
          );
        })}
      </Stagger>

      {error && data ? (
        <div className={styles.infoBox} role="alert">
          <span>Showing the last good numbers — the latest refresh failed: {error.message}</span>
        </div>
      ) : null}

      <div className={styles.grid2}>
        <section className="panel">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Where the words go</h2>
            <span className={styles.sectionNote}>Last 30 days</span>
          </div>

          {popularCategories.length ? (
            <>
              <SparkBars points={popularCategories} />
              <div className={styles.barList} style={{ marginTop: 'var(--sp-4)' }}>
                {popularCategories.slice(0, 4).map((cat) => (
                  <Bar key={cat.key} label={cat.label} value={cat.count} max={maxCategory} count={cat.count} />
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              title="Nothing written yet"
              message="No Sparks were created in the last 30 days — check back once people start writing."
            />
          )}
        </section>

        <section className="panel">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Account health</h2>
            <span className={styles.sectionNote}>{users.total.toLocaleString()} total</span>
          </div>

          <div className={styles.barList}>
            <Bar label="Active" value={users.active} max={healthMax} count={users.active} />
            <Bar label="Verified" value={users.verified} max={healthMax} count={users.verified} tone="cool" />
            <Bar
              label="Deactivated"
              value={users.deactivated}
              max={healthMax}
              count={users.deactivated}
              tone="sage"
            />
          </div>

          <div className={styles.tileGrid} style={{ marginTop: 'var(--sp-4)' }}>
            <div className={styles.tile}>
              <p className={styles.tileLabel}>New · 7 days</p>
              <p className={styles.tileValue}>{users.newLast7Days}</p>
            </div>
            <div className={styles.tile}>
              <p className={styles.tileLabel}>New · 30 days</p>
              <p className={styles.tileValue}>{users.newLast30Days}</p>
            </div>
            <div className={styles.tile}>
              <p className={styles.tileLabel}>Delivery health</p>
              <p className={styles.tileValue}>{letters.deliveryRate === null ? '—' : `${letters.deliveryRate}%`}</p>
            </div>
          </div>
        </section>
      </div>

      <div className={styles.grid2}>
        <section className="panel">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Recent sign-ups</h2>
            <Link className={styles.sectionNote} to="/admin/users">
              Everyone
            </Link>
          </div>

          {recentUsers.length ? (
            <div className={styles.list}>
              {recentUsers.map((person) => {
                const id = person._id || person.id;
                return (
                  <Link key={id} to={`/admin/users/${id}`} className={styles.listItem}>
                    <Avatar name={person.name} size={38} />
                    <span className={styles.listMain}>
                      <span className={styles.listTitle}>{person.name}</span>
                      <span className={styles.listSub}>{person.email}</span>
                    </span>
                    <span className={styles.chipsRow}>
                      {person.role === 'ADMIN' ? (
                        <Chip tone="gold" className={styles.roleChip}>
                          Admin
                        </Chip>
                      ) : null}
                      <StatusBadge
                        status={person.status}
                        label={person.status === 'ACTIVE' ? 'Active' : 'Deactivated'}
                        tone={person.status === 'ACTIVE' ? 'delivered' : 'archived'}
                      />
                    </span>
                    <span className={styles.listEnd}>{formatRelative(person.createdAt)}</span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Users}
              title="No accounts yet"
              message="When people join DearSpark they show up here, newest first."
            />
          )}
        </section>

        <section className="panel">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>On the way out</h2>
            <span className={styles.sectionNote}>Next 5 deliveries</span>
          </div>

          {dueSoon.length ? (
            <div className={styles.list}>
              {dueSoon.map((letter) => {
                const id = letter._id || letter.id;
                return (
                  <Link key={id} to={`/admin/letters/${id}`} className={styles.listItem}>
                    <span className={styles.statIcon} aria-hidden="true">
                      <Clock size={16} />
                    </span>
                    <span className={styles.listMain}>
                      <span className={styles.listTitle}>{letter.title || 'Untitled Spark'}</span>
                      <span className={styles.listSub}>
                        {formatDateShort(letter.scheduledFor)} ·{' '}
                        {formatRelative(letter.scheduledFor)}
                      </span>
                    </span>
                    <Chip>{letter.recipientType}</Chip>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Clock}
              title="Nothing scheduled"
              message="Sealed Sparks with a future delivery date will line up here."
            />
          )}
        </section>
      </div>

      <section className="panel">
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>Jump to</h2>
          <span className={styles.sectionNote}>Control centre</span>
        </div>
        <div className={styles.quickGrid}>
          {QUICK_LINKS.map((link) => (
            <Link key={link.to} to={link.to} className={styles.quickLink}>
              <span className={styles.quickIcon} aria-hidden="true">
                <link.icon size={16} />
              </span>
              <span className={styles.quickText}>
                <span className={styles.quickTitle}>{link.title}</span>
                <span className={styles.quickDesc}>{link.desc}</span>
              </span>
              <ArrowRight className={styles.quickArrow} size={15} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default AdminDashboard;
