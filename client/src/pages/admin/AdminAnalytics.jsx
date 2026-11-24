import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BarChart3, RefreshCw, Send, Sparkles, Users } from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { Chip } from '../../components/ui/StatusBadge.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import { REACTIONS, STATUS } from '../../utils/constants.js';
import { formatDateShort } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import styles from './admin.module.css';

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

const GOLD = '#e8c07a';
const SKY = '#8fb6e8';

const REACTION_MAP = Object.fromEntries(REACTIONS.map((r) => [r.key, r]));

/* ── Date helpers (server buckets are local YYYY-MM-DD) ────── */
const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function buildAxis(days) {
  const out = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    out.push(dayKey(d));
  }
  return out;
}

function toMap(series) {
  return new Map((series || []).map((p) => [p.date, p.value]));
}

/**
 * Pure-SVG trend chart — two series over a shared day axis.
 * An animated path draw (pathLength) under reduced-motion becomes static.
 */
function TrendChart({ axis, series }) {
  const reduced = useReducedMotion();

  const W = 720;
  const H = 240;
  const pad = { l: 36, r: 10, t: 14, b: 24 };

  const max = Math.max(1, ...series.flatMap((s) => axis.map((k) => s.map.get(k) || 0)));
  const niceMax = Math.max(2, Math.ceil(max / 2) * 2);

  const x = (i) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, axis.length - 1);
  const y = (v) => H - pad.b - (v / niceMax) * (H - pad.t - pad.b);

  const line = (s) => axis.map((k, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(s.map.get(k) || 0).toFixed(1)}`).join(' ');

  const labelIdx = [0, Math.floor((axis.length - 1) / 2), axis.length - 1].filter(
    (v, i, arr) => arr.indexOf(v) === i,
  );

  return (
    <>
      <svg className={styles.chartSvg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily registrations and new Sparks">
        {/* grid */}
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line className={styles.gridLine} x1={pad.l} x2={W - pad.r} y1={y(niceMax * t)} y2={y(niceMax * t)} />
            <text className={styles.axisText} x={4} y={y(niceMax * t) + 3}>
              {Math.round(niceMax * t)}
            </text>
          </g>
        ))}

        {/* x labels */}
        {labelIdx.map((i) => (
          <text
            key={i}
            className={styles.axisText}
            x={x(i)}
            y={H - 6}
            textAnchor={i === 0 ? 'start' : i === axis.length - 1 ? 'end' : 'middle'}
          >
            {formatDateShort(`${axis[i]}T00:00:00`)}
          </text>
        ))}

        {/* series */}
        {series.map((s, si) => (
          <motion.path
            key={`${s.name}-${axis.length}`}
            d={line(s)}
            fill="none"
            stroke={s.color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1], delay: si * 0.18 }}
          />
        ))}

        {/* end dots */}
        {series.map((s) => {
          const last = axis.length - 1;
          return (
            <circle
              key={`dot-${s.name}`}
              cx={x(last)}
              cy={y(s.map.get(axis[last]) || 0)}
              r={3.5}
              fill={s.color}
            />
          );
        })}
      </svg>

      <div className={styles.legend}>
        {series.map((s) => (
          <span key={s.name} className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: s.color }} aria-hidden="true" />
            {s.name}
          </span>
        ))}
      </div>
    </>
  );
}

export function AdminAnalytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminApi.analytics(days);
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) setError(toApiError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [days, tick]);

  const axis = useMemo(() => buildAxis(days), [days]);

  const chartSeries = useMemo(() => {
    if (!data) return [];
    return [
      { name: 'New Sparks', color: GOLD, map: toMap(data.lettersCreated) },
      { name: 'Registrations', color: SKY, map: toMap(data.registrations) },
    ];
  }, [data]);

  const categoryMax = useMemo(
    () => Math.max(1, ...(data?.categories || []).map((c) => c.count)),
    [data],
  );

  if (error && !data) {
    return (
      <div className={styles.page}>
        <EmptyState
          icon={BarChart3}
          tone="error"
          title={error.status === 403 ? 'Administrators only' : 'We couldn’t load analytics'}
          message={error.status === 403 ? 'Your account does not have permission here.' : error.message}
          action={
            <Button icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const rates = data?.rates;
  const visibility = data?.visibility;

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.pageHeadText}>
          <span className="eyebrow">Insight</span>
          <h1 className={styles.pageTitle}>Analytics</h1>
          <p className={styles.pageDesc}>
            How DearSpark breathes — words written, Sparks carried, and the moments people choose. Counts
            only; letters are never sampled or read here.
          </p>
        </div>
        <div className={styles.headActions}>
          <div className={styles.rangeChips} role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                className={cx(styles.rangeChip, days === r.days && styles.active)}
                aria-pressed={days === r.days}
                disabled={loading}
                onClick={() => setDays(r.days)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            loading={loading}
            aria-label="Refresh analytics"
            onClick={() => setTick((t) => t + 1)}
          >
            Refresh
          </Button>
        </div>
      </header>

      {loading && !data ? (
        <div className={styles.stack}>
          <div className={styles.tileGrid}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={styles.skelPanel}>
                <Skeleton width="55%" height={12} />
                <div style={{ height: 12 }} />
                <Skeleton width="40%" height={26} />
              </div>
            ))}
          </div>
          <div className={styles.skelPanel} style={{ height: 300 }} />
          <span className="sr-only" role="status">
            Loading analytics
          </span>
        </div>
      ) : data ? (
        <Reveal className={styles.stack}>
          {/* ── KPI row ── */}
          <div className={styles.tileGrid}>
            <div className={styles.tile}>
              <div className={styles.tileHead}>
                <span className={styles.tileIcon} aria-hidden="true">
                  <Send size={16} />
                </span>
                <span className={styles.tileLabel}>Delivery rate</span>
              </div>
              <span className={styles.tileValue}>
                {rates?.deliveryRate != null ? `${rates.deliveryRate}%` : '—'}
              </span>
              <span className={styles.tileMeta}>
                {rates?.totalSealed ?? 0} Sparks sealed in total
              </span>
            </div>

            <div className={styles.tile}>
              <div className={styles.tileHead}>
                <span className={styles.tileIcon} aria-hidden="true">
                  <Sparkles size={16} />
                </span>
                <span className={styles.tileLabel}>Open rate</span>
              </div>
              <span className={styles.tileValue}>{rates?.openRate != null ? `${rates.openRate}%` : '—'}</span>
              <span className={styles.tileMeta}>of delivered Sparks were actually opened</span>
            </div>

            <div className={styles.tile}>
              <div className={styles.tileHead}>
                <span className={styles.tileIcon} aria-hidden="true">
                  <Users size={16} />
                </span>
                <span className={styles.tileLabel}>Active senders</span>
              </div>
              <span className={styles.tileValue}>{data.activeSenders ?? 0}</span>
              <span className={styles.tileMeta}>wrote at least one Spark in {days} days</span>
            </div>

            <div className={styles.tile}>
              <div className={styles.tileHead}>
                <span className={styles.tileIcon} aria-hidden="true">
                  <BarChart3 size={16} />
                </span>
                <span className={styles.tileLabel}>In the {days}-day window</span>
              </div>
              <span className={styles.tileValue}>
                {(data.lettersCreated || []).reduce((s, p) => s + p.value, 0)}
              </span>
              <span className={styles.tileMeta}>new Sparks written</span>
            </div>
          </div>

          {/* ── Trend ── */}
          <section className={styles.panel}>
            <div className={styles.sectionHead}>
              <div>
                <h2 className={styles.sectionTitle}>Words &amp; writers</h2>
                <p className={styles.sectionNote}>Daily totals across the selected window.</p>
              </div>
            </div>
            {chartSeries.length ? (
              <TrendChart key={days} axis={axis} series={chartSeries} />
            ) : (
              <p className={styles.sectionNote}>No activity in this window yet.</p>
            )}
          </section>

          <div className={styles.grid2}>
            {/* ── Categories ── */}
            <section className={styles.panel}>
              <div className={styles.sectionHead}>
                <div>
                  <h2 className={styles.sectionTitle}>Occasions</h2>
                  <p className={styles.sectionNote}>What people are writing about, newest window.</p>
                </div>
              </div>
              {data.categories.length ? (
                <div className={styles.barList}>
                  {data.categories.map((c) => (
                    <div key={c.key} className={styles.barRow}>
                      <span className={styles.barLabel}>{c.label}</span>
                      <span className={styles.barTrack}>
                        <span
                          className={cx(styles.barFill, c.count === categoryMax && styles.cool)}
                          style={{ width: `${Math.max(4, (c.count / categoryMax) * 100)}%` }}
                        />
                      </span>
                      <span className={cx(styles.barLabel, styles.barCount)}>{c.count}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={styles.sectionNote}>No Sparks written in this window.</p>
              )}
            </section>

            {/* ── Status mix + visibility ── */}
            <section className={styles.panel}>
              <div className={styles.sectionHead}>
                <div>
                  <h2 className={styles.sectionTitle}>Where Sparks are</h2>
                  <p className={styles.sectionNote}>Lifecycle mix of everything ever sealed.</p>
                </div>
              </div>

              <div className={styles.chipsRow}>
                {data.statusMix.map((row) => {
                  const meta = STATUS[row.status] || { label: row.status };
                  return (
                    <Chip key={row.status} tone="gold" title={`${meta.label} Sparks`}>
                      {meta.label}: {row.count}
                    </Chip>
                  );
                })}
              </div>

              <div className={styles.stack} style={{ marginTop: 14 }}>
                <div className={styles.barRow}>
                  <span className={styles.barLabel}>Public Sparks</span>
                  <span className={styles.barTrack}>
                    <span className={styles.barFill} style={{ width: `${visibility?.public ? 100 : 0}%` }} />
                  </span>
                  <span className={cx(styles.barLabel, styles.barCount)}>{visibility?.public ?? 0}</span>
                </div>
                <div className={styles.barRow}>
                  <span className={styles.barLabel}>— published anonymously</span>
                  <span className={styles.barTrack}>
                    <span
                      className={cx(styles.barFill, styles.sage)}
                      style={{
                        width: `${
                          visibility?.public ? Math.max(3, ((visibility?.anonymous || 0) / visibility.public) * 100) : 0
                        }%`,
                      }}
                    />
                  </span>
                  <span className={cx(styles.barLabel, styles.barCount)}>{visibility?.anonymous ?? 0}</span>
                </div>
                <div className={styles.barRow}>
                  <span className={styles.barLabel}>— published with a signature</span>
                  <span className={styles.barTrack}>
                    <span
                      className={cx(styles.barFill, styles.cool)}
                      style={{
                        width: `${
                          visibility?.public ? Math.max(3, ((visibility?.signed || 0) / visibility.public) * 100) : 0
                        }%`,
                      }}
                    />
                  </span>
                  <span className={cx(styles.barLabel, styles.barCount)}>{visibility?.signed ?? 0}</span>
                </div>
              </div>
            </section>
          </div>

          {/* ── Reactions ── */}
          <section className={styles.panel}>
            <div className={styles.sectionHead}>
              <div>
                <h2 className={styles.sectionTitle}>How people react</h2>
                <p className={styles.sectionNote}>Every reaction ever left on a public Spark.</p>
              </div>
            </div>
            {data.reactionMix.length ? (
              <div>
                {data.reactionMix.map((row) => {
                  const meta = REACTION_MAP[row.type];
                  const total = data.reactionMix.reduce((s, r) => s + r.count, 0);
                  return (
                    <div key={row.type} className={styles.reactionRow}>
                      <span className={styles.reactionEmoji} aria-hidden="true">
                        {meta?.emoji || '✨'}
                      </span>
                      <span className={styles.reactionMain}>
                        <span className={styles.reactionLabel}>{meta?.label || row.type}</span>
                      </span>
                      <span className={styles.reactionValue}>{row.count}</span>
                      <span className={styles.legendItem} style={{ minWidth: 56, justifyContent: 'flex-end' }}>
                        {total ? `${Math.round((row.count / total) * 100)}%` : '0%'}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className={styles.sectionNote}>No reactions yet — the first one will appear here.</p>
            )}
          </section>
        </Reveal>
      ) : null}

      {error && data ? (
        <div className={styles.infoBox} role="alert">
          <span>The last refresh failed: {error.message}</span>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
            Retry
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export default AdminAnalytics;
