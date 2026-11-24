import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Flag, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input, Select, Textarea } from '../../components/ui/Field.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Chip, StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import { REPORT_REASONS } from '../../utils/constants.js';
import { formatDateShort, formatDateTime, formatRelative } from '../../utils/dates.js';
import styles from './admin.module.css';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Every status' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'REVIEWED', label: 'Reviewed' },
  { value: 'DISMISSED', label: 'Dismissed' },
  { value: 'ACTIONED', label: 'Actioned' },
  { value: 'ARCHIVED', label: 'Archived' },
];

const STATUS_META = {
  PENDING: { label: 'Pending', tone: 'scheduled' },
  REVIEWED: { label: 'Reviewed', tone: 'opened' },
  DISMISSED: { label: 'Dismissed', tone: 'draft' },
  ACTIONED: { label: 'Actioned', tone: 'delivered' },
  ARCHIVED: { label: 'Archived', tone: 'archived' },
};

const REASON_LABELS = Object.fromEntries(REPORT_REASONS.map((r) => [r.key, r.label]));

const DECISIONS = [
  { value: 'PENDING', label: 'Keep pending' },
  { value: 'REVIEWED', label: 'Reviewed — no further action' },
  { value: 'DISMISSED', label: 'Dismiss the report' },
  { value: 'ACTIONED', label: 'Action the report' },
  { value: 'ARCHIVED', label: 'Archive' },
];

const PAGE_SIZE = 10;

function reasonLabel(reason) {
  if (REASON_LABELS[reason]) return REASON_LABELS[reason];
  return String(reason || 'other')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function AdminReports() {
  const toast = useToast();
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Review modal
  const [active, setActive] = useState(null); // report being reviewed
  const [decision, setDecision] = useState('REVIEWED');
  const [actionTaken, setActionTaken] = useState('');
  const [removeContent, setRemoveContent] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminApi.reports({ page, limit: PAGE_SIZE, status });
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
  }, [page, status, tick]);

  const items = data?.items || [];
  const pagination = data?.pagination;

  const openReview = (report) => {
    setActive(report);
    setDecision(report.status || 'REVIEWED');
    setActionTaken(report.actionTaken || '');
    setRemoveContent(false);
  };

  const submitReview = async () => {
    if (!active) return;
    setSaving(true);
    try {
      await adminApi.updateReport(active.id, {
        status: decision,
        actionTaken: actionTaken.trim(),
        removeContent: removeContent === true,
      });
      toast.success(removeContent ? 'Report actioned — the Spark was removed.' : 'Report updated.');
      setActive(null);
      setTick((t) => t + 1);
    } catch (err) {
      toast.fromError(err);
    } finally {
      setSaving(false);
    }
  };

  const renderBody = () => {
    if (loading && !data) {
      return (
        <div className={styles.stack}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={styles.reportItem}>
              <Skeleton width="40%" height={16} />
              <div style={{ height: 10 }} />
              <Skeleton width="90%" height={13} />
              <div style={{ height: 7 }} />
              <Skeleton width="70%" height={13} />
            </div>
          ))}
          <span className="sr-only" role="status">
            Loading reports
          </span>
        </div>
      );
    }

    if (error && !data) {
      return (
        <EmptyState
          icon={Flag}
          tone="error"
          title={error.status === 403 ? 'Administrators only' : 'We couldn’t load reports'}
          message={error.status === 403 ? 'Your account does not have permission here.' : error.message}
          action={
            <Button icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
              Try again
            </Button>
          }
        />
      );
    }

    if (!items.length) {
      return (
        <EmptyState
          icon={status === 'ALL' ? Flag : Search}
          title={status === 'ALL' ? 'No reports — the waters are calm' : 'No reports with this status'}
          message={
            status === 'ALL'
              ? 'When someone reports a public Spark, it lands here for a human review.'
              : 'Try another status filter to see the rest of the queue.'
          }
          action={
            status !== 'ALL' ? (
              <Button variant="outline" onClick={() => { setStatus('ALL'); setPage(1); }}>
                Show every report
              </Button>
            ) : null
          }
        />
      );
    }

    return (
      <>
        <div className={styles.stack}>
          {items.map((report) => {
            const meta = STATUS_META[report.status] || { label: report.status, tone: 'neutral' };
            return (
              <article key={report.id} className={styles.reportItem}>
                <div className={styles.reportHead}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <Chip tone="peach" title={`Report reason: ${reasonLabel(report.reason)}`}>
                      {reasonLabel(report.reason)}
                    </Chip>
                    <StatusBadge status={report.status} label={meta.label} tone={meta.tone} />
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--muted-2)' }}>
                    Filed {formatRelative(report.createdAt)}
                  </span>
                </div>

                {report.description ? <p className={styles.reportBody}>{report.description}</p> : null}

                <div className={styles.reportMeta}>
                  <span>
                    Reporter:{' '}
                    {report.reporter ? <strong style={{ color: 'var(--ink-soft)' }}>{report.reporter.name}</strong> : 'removed account'}
                  </span>
                  <span>
                    Spark:{' '}
                    {report.letter ? (
                      <Link
                        to={`/admin/letters/${report.letter.id}`}
                        style={{ color: 'var(--gold)', textDecoration: 'none' }}
                      >
                        {report.letter.title || 'Untitled Spark'}
                      </Link>
                    ) : (
                      'no longer exists'
                    )}
                  </span>
                  {report.letter ? <span>Moderation: {report.letter.moderation}</span> : null}
                  {report.reviewedBy ? <span>Review by {report.reviewedBy}</span> : null}
                  {report.reviewedAt ? <span>Reviewed {formatDateShort(report.reviewedAt)}</span> : null}
                </div>

                <div className={styles.reportMeta} style={{ marginTop: 12, alignItems: 'center' }}>
                  <Button variant="outline" size="sm" onClick={() => openReview(report)}>
                    {report.status === 'PENDING' ? 'Review' : 'Update decision'}
                  </Button>
                  {report.letter ? (
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => {
                        const w = window.open(`/admin/letters/${report.letter.id}`, '_blank');
                        if (!w) toast.info('Allow pop-ups to open the Spark in a new tab.');
                      }}
                    >
                      Open Spark
                    </Button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>

        {pagination ? (
          <div className={styles.tableFoot} style={{ padding: '14px 0 0' }}>
            <div className={styles.pagination}>
              <span className={styles.pageInfo}>
                {pagination.total} {pagination.total === 1 ? 'report' : 'reports'} · Page {pagination.page} of{' '}
                {pagination.pages}
              </span>
              <span className={styles.pagerBtns}>
                <Button
                  variant="outline"
                  size="sm"
                  icon={ChevronLeft}
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  iconRight={ChevronRight}
                  disabled={!pagination.hasMore || loading}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </span>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className={styles.infoBox} role="alert" style={{ marginTop: 12 }}>
            <span>The last refresh failed: {error.message}</span>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
              Retry
            </Button>
          </div>
        ) : null}
      </>
    );
  };

  const pendingCount = items.filter((r) => r.status === 'PENDING').length;

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.pageHeadText}>
          <span className="eyebrow">Trust &amp; safety</span>
          <h1 className={styles.pageTitle}>Reports</h1>
          <p className={styles.pageDesc}>
            Everything the community has flagged. Read the words, weigh the context, and record a decision —
            removing content is always a deliberate, logged act.
          </p>
        </div>
        <div className={styles.headActions}>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            loading={loading}
            aria-label="Refresh reports"
            onClick={() => setTick((t) => t + 1)}
          >
            Refresh
          </Button>
        </div>
      </header>

      <Reveal className={styles.stack}>
        <div className={styles.filters}>
          <Field label="Status" className={styles.filterField}>
            {({ id }) => (
              <Select
                id={id}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {pendingCount > 0 ? (
            <div className={styles.infoBox} style={{ flex: 1 }}>
              <ShieldAlert size={17} aria-hidden="true" style={{ color: 'var(--gold)', flex: '0 0 auto', marginTop: 2 }} />
              <span>
                <strong>{pendingCount}</strong> pending {pendingCount === 1 ? 'report' : 'reports'} on this page
                are waiting for a decision.
              </span>
            </div>
          ) : null}
        </div>

        <div aria-busy={loading} className={styles.stack}>
          {renderBody()}
        </div>
      </Reveal>

      {/* ── Review modal ── */}
      <Modal
        open={Boolean(active)}
        onClose={() => (saving ? undefined : setActive(null))}
        title="Record a decision"
        description={
          active?.letter
            ? `On “${active.letter.title || 'Untitled Spark'}” — reported for ${reasonLabel(active.reason)}.`
            : 'This report’s Spark no longer exists; you can still record the decision.'
        }
        footer={
          <div className={styles.saveActions}>
            <Button variant="ghost" onClick={() => setActive(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submitReview} loading={saving}>
              Save decision
            </Button>
          </div>
        }
      >
        <div className={styles.modalStack}>
          <Field label="Decision">
            {({ id }) => (
              <Select id={id} value={decision} onChange={(e) => setDecision(e.target.value)} disabled={saving}>
                {DECISIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Action taken" hint="Shown to moderators and, if content is removed, to its author. Max 300 characters.">
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                rows={3}
                maxLength={300}
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                placeholder="e.g. Removed for sharing personal information; author notified."
                disabled={saving}
              />
            )}
          </Field>

          <label className={styles.toggleRow} htmlFor="remove-content" style={{ cursor: 'pointer' }}>
            <span className={styles.toggleCopy}>
              <span className={styles.toggleLabel}>Remove the reported Spark</span>
              <span className={styles.toggleHint}>
                The letter is taken down, its author is notified, and any delivered copy is archived out of
                the public feed.
              </span>
            </span>
            <span className={`${styles.switch} ${removeContent ? styles.dangerOn : ''}`}>
              <input
                id="remove-content"
                type="checkbox"
                className={styles.switchInput}
                checked={removeContent}
                onChange={(e) => setRemoveContent(e.target.checked)}
                disabled={saving}
              />
              <span className={styles.switchTrack} aria-hidden="true">
                <span className={styles.switchThumb} />
              </span>
            </span>
          </label>

          {removeContent ? (
            <div className={styles.warningBox}>
              <ShieldAlert size={17} className={styles.warningIcon} aria-hidden="true" />
              <span>
                <strong>This removes content permanently from public view.</strong> The author keeps a record
                of the decision. Only continue if the report is well-founded.
              </span>
            </div>
          ) : null}

          <p className={styles.confirmLine}>
            Decisions are logged against your account with the current time ({formatDateTime(new Date())}).
          </p>
        </div>
      </Modal>
    </div>
  );
}

export default AdminReports;
