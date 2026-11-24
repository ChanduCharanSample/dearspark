import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Copy,
  EyeOff,
  Flag,
  Inbox,
  Mail,
  RefreshCw,
  RotateCcw,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Button, ButtonLink } from '../../components/ui/Button.jsx';
import { Field, Textarea } from '../../components/ui/Field.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Chip, StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import { REPORT_REASONS, STATUS } from '../../utils/constants.js';
import { cx } from '../../utils/cx.js';
import { formatDate, formatDateTime, formatRelative } from '../../utils/dates.js';
import styles from './admin.module.css';

const REASON_LABELS = Object.fromEntries(REPORT_REASONS.map((r) => [r.key, r.label]));

const MODERATION_TONE = { VISIBLE: 'delivered', ARCHIVED: 'archived', REMOVED: 'danger' };
const MODERATION_LABEL = { VISIBLE: 'Visible', ARCHIVED: 'Archived', REMOVED: 'Removed' };

const ACTIONS = {
  archive: {
    title: 'Archive this Spark?',
    description: 'It stays with its author but disappears from public view and search.',
    confirm: 'Archive',
    variant: 'primary',
  },
  restore: {
    title: 'Restore this Spark?',
    description: 'It becomes visible again everywhere it appeared before moderation.',
    confirm: 'Restore',
    variant: 'primary',
  },
  remove: {
    title: 'Remove this Spark?',
    description: 'Content is taken down for breaking community guidelines — the author is notified.',
    confirm: 'Remove',
    variant: 'danger',
  },
};

function errorCopy(info) {
  if (info.status === 404) {
    return { title: 'That Spark no longer exists', message: 'It may have been deleted by its author.' };
  }
  if (info.status === 403) {
    return { title: 'Administrators only', message: 'Your account does not have permission to open this Spark.' };
  }
  return { title: 'We couldn’t open this Spark', message: info.message };
}

export function AdminLetterDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);

  const [pendingAction, setPendingAction] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await adminApi.letter(id);
      setData(payload);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, tick]);

  const copyId = async () => {
    if (!data?.letter?.id) return;
    try {
      await navigator.clipboard.writeText(data.letter.id);
      toast.success('Spark ID copied to your clipboard.');
    } catch {
      toast.error('Copying was blocked — select the ID and copy it manually.');
    }
  };

  const confirmModeration = async () => {
    if (!pendingAction) return;
    setBusy(true);
    try {
      const res = await adminApi.moderateLetter(id, {
        action: pendingAction,
        reason: reason.trim() || undefined,
      });
      toast.success(res?.message || 'Moderation action applied.');
      setPendingAction(null);
      setReason('');
      setTick((t) => t + 1);
    } catch (err) {
      toast.fromError(err);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingBlock}>
          <Skeleton width="200px" height={14} />
          <Skeleton width="420px" height={34} />
          <div className={styles.detail}>
            <div className={styles.skelPanel} style={{ minHeight: 320 }}>
              <Skeleton width="70%" height={16} />
              <Skeleton width="100%" height={14} />
              <Skeleton width="96%" height={14} />
              <Skeleton width="88%" height={14} />
              <Skeleton width="60%" height={14} />
            </div>
            <div className={styles.skelPanel}>
              <Skeleton width="55%" height={18} />
              <Skeleton width="100%" height={46} radius={12} />
              <Skeleton width="100%" height={46} radius={12} />
            </div>
          </div>
          <span className="sr-only" role="status">
            Loading Spark details
          </span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    const copy = errorCopy(error);
    return (
      <div className={styles.page}>
        <button type="button" className={styles.backLink} onClick={() => navigate('/admin/letters')}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to Sparks
        </button>
        <EmptyState
          icon={error.status === 404 ? Inbox : Mail}
          tone="error"
          title={copy.title}
          message={copy.message}
          action={
            error.status === 404 ? (
              <Button onClick={() => navigate('/admin/letters')}>Back to Sparks</Button>
            ) : (
              <Button icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
                Try again
              </Button>
            )
          }
        />
      </div>
    );
  }

  const { letter, author, openReports } = data;
  const meta = STATUS[letter.status] || { label: letter.status, tone: 'neutral' };
  const moderationStatus = letter.moderation?.status || 'VISIBLE';
  const authorRedacted = Boolean(author?.redacted);

  const actionAllowed = {
    archive: moderationStatus === 'VISIBLE',
    restore: moderationStatus !== 'VISIBLE',
    remove: moderationStatus !== 'REMOVED',
  };

  const record = [
    { key: 'Status', value: <StatusBadge status={letter.status} label={meta.label} tone={meta.tone} /> },
    {
      key: 'Moderation',
      value: (
        <StatusBadge
          status={moderationStatus}
          label={MODERATION_LABEL[moderationStatus] || moderationStatus}
          tone={MODERATION_TONE[moderationStatus] || 'neutral'}
        />
      ),
    },
    { key: 'Recipient', value: letter.recipientType },
    ...(letter.recipientName ? [{ key: 'Addressed to', value: letter.recipientName }] : []),
    { key: 'Category', value: letter.categoryLabel || letter.category },
    { key: 'Visibility', value: letter.isPublic ? 'Public Discover feed' : 'Private' },
    { key: 'Written', value: formatDateTime(letter.createdAt) },
    ...(letter.scheduledFor ? [{ key: 'Scheduled for', value: formatDateTime(letter.scheduledFor) }] : []),
    ...(letter.deliveredAt ? [{ key: 'Delivered', value: formatDateTime(letter.deliveredAt) }] : []),
    ...(letter.openedAt ? [{ key: 'Opened', value: formatDateTime(letter.openedAt) }] : []),
    { key: 'Reactions', value: String(letter.reactionTotal ?? 0) },
    { key: 'Delivery attempts', value: String(letter.deliveryAttempts ?? 0) },
  ];

  const modal = pendingAction ? ACTIONS[pendingAction] : null;

  return (
    <div className={styles.page}>
      <button type="button" className={styles.backLink} onClick={() => navigate('/admin/letters')}>
        <ArrowLeft size={15} aria-hidden="true" /> All Sparks
      </button>

      <header className={styles.pageHead}>
        <div className={styles.pageHeadText}>
          <span className="eyebrow">Spark</span>
          <h1 className={styles.pageTitle}>{letter.title || 'Untitled Spark'}</h1>
          <div className={styles.chipsRow} style={{ marginTop: 12 }}>
            <StatusBadge status={letter.status} label={meta.label} tone={meta.tone} />
            <Chip>{letter.recipientType}</Chip>
            <Chip>{letter.categoryLabel || letter.category}</Chip>
            {letter.isAuthorRedacted ? <Chip tone="gold">Anonymous author</Chip> : null}
            <Chip tone={letter.isPublic ? 'gold' : 'quiet'}>
              {letter.isPublic ? 'Public' : 'Private'}
            </Chip>
          </div>
        </div>

        <div className={styles.headActions}>
          <Button variant="outline" size="sm" icon={Copy} onClick={copyId}>
            Copy ID
          </Button>
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={() => setTick((t) => t + 1)}>
            Refresh
          </Button>
        </div>
      </header>

      <div className={styles.detail}>
        <div className={styles.detailMain}>
          <Reveal className={styles.letterCard}>
            <div className={styles.letterMeta}>
              <span>{letter.categoryLabel || letter.category}</span>
              <span>{formatDate(letter.createdAt)}</span>
              <span>{MODERATION_LABEL[moderationStatus] || moderationStatus}</span>
            </div>
            <div className={cx('letter-prose', styles.letterBody)}>{letter.content}</div>
            {letter.signature ? <p className={styles.letterSignature}>{letter.signature}</p> : null}
          </Reveal>

          <Reveal className="panel" delay={0.05}>
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Reports about this Spark</h2>
                <p className={styles.cardNote}>
                  {openReports.length
                    ? `${openReports.length} ${openReports.length === 1 ? 'report' : 'reports'} filed by readers.`
                    : 'Nobody has flagged this Spark.'}
                </p>
              </div>
              <Link className={styles.sectionNote} to="/admin/reports">
                All reports
              </Link>
            </div>

            {openReports.length ? (
              <div className={styles.stack}>
                {openReports.map((report) => {
                  const reportId = report._id || report.id;
                  const reporter = report.reporter;
                  return (
                    <article key={reportId} className={styles.reportItem}>
                      <div className={styles.reportHead}>
                        <span className={styles.chipsRow}>
                          <Chip tone="gold">{REASON_LABELS[report.reason] || report.reason}</Chip>
                          <StatusBadge status={report.status} label={report.status} tone={reportTone(report.status)} />
                        </span>
                        <span className={styles.listEnd}>{formatRelative(report.createdAt)}</span>
                      </div>
                      {report.description ? <p className={styles.reportBody}>{report.description}</p> : null}
                      <p className={styles.reportMeta}>
                        <span>
                          Reported by {reporter?.name || 'a deleted account'}
                          {reporter?.email ? ` · ${reporter.email}` : ''}
                        </span>
                      </p>
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={Flag}
                title="No reports"
                message="Nothing about this Spark has been flagged by readers."
              />
            )}
          </Reveal>
        </div>

        <div className={styles.detailSide}>
          <Reveal className="panel" delay={0.08}>
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Moderation</h2>
                <p className={styles.cardNote}>
                  {letter.moderation?.reason
                    ? `Last reason: ${letter.moderation.reason}`
                    : 'Actions notify the author with your reason.'}
                </p>
              </div>
            </div>

            <div className={styles.actionGrid}>
              <Button
                variant="outline"
                icon={Archive}
                disabled={!actionAllowed.archive}
                onClick={() => {
                  setPendingAction('archive');
                  setReason('');
                }}
              >
                Archive
              </Button>
              <Button
                variant="primary"
                icon={RotateCcw}
                disabled={!actionAllowed.restore}
                onClick={() => {
                  setPendingAction('restore');
                  setReason('');
                }}
              >
                Restore
              </Button>
              <Button
                variant="danger"
                icon={Trash2}
                disabled={!actionAllowed.remove}
                onClick={() => {
                  setPendingAction('remove');
                  setReason('');
                }}
              >
                Remove
              </Button>
            </div>

            {letter.moderation?.reviewedAt ? (
              <p className={styles.cardNote} style={{ marginTop: 'var(--sp-4)' }}>
                Last reviewed {formatRelative(letter.moderation.reviewedAt)}.
              </p>
            ) : null}
          </Reveal>

          <Reveal className="panel" delay={0.12}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>Author</h2>
            </div>

            {authorRedacted ? (
              <div className={styles.redactCard}>
                <EyeOff className={styles.redactIcon} size={18} aria-hidden="true" />
                <div>
                  <p className={styles.redactTitle}>Identity withheld</p>
                  <p className={styles.redactText}>
                    {author.note || 'This Spark was published anonymously. Author identity is hidden from moderators.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className={styles.stack}>
                <p className={styles.identityName} style={{ fontSize: '1.1rem' }}>
                  {author.name}
                </p>
                <p className={styles.identityMeta}>{author.email}</p>
                <div className={styles.chipsRow}>
                  <StatusBadge
                    status={author.status}
                    label={author.status === 'ACTIVE' ? 'Active' : 'Deactivated'}
                    tone={author.status === 'ACTIVE' ? 'delivered' : 'archived'}
                  />
                  <Chip tone={author.isEmailVerified ? 'gold' : 'quiet'}>
                    {author.isEmailVerified ? 'Verified' : 'Unverified'}
                  </Chip>
                </div>
                <ButtonLink href={`/admin/users/${author.id}`} variant="outline" size="sm">
                  Open account
                </ButtonLink>
              </div>
            )}
          </Reveal>

          <Reveal className="panel" delay={0.16}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>Record</h2>
            </div>

            <div className={styles.metaList}>
              {record.map((row) => (
                <div key={row.key} className={styles.metaRow}>
                  <span className={styles.metaKey}>{row.key}</span>
                  <span className={styles.metaValue}>{row.value}</span>
                </div>
              ))}
              <div className={styles.metaRow}>
                <span className={styles.metaKey}>Spark ID</span>
                <span className={styles.metaValue}>
                  <span className={styles.idRow}>
                    <span className={styles.code} title={letter.id}>
                      {letter.id}
                    </span>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={copyId}
                      aria-label="Copy Spark ID"
                      title="Copy Spark ID"
                    >
                      <Copy size={15} aria-hidden="true" />
                    </button>
                  </span>
                </span>
              </div>
            </div>
          </Reveal>
        </div>
      </div>

      <Modal
        open={Boolean(pendingAction)}
        onClose={() => {
          if (!busy) setPendingAction(null);
        }}
        title={modal?.title || ''}
        description={modal?.description}
        footer={
          <>
            <Button variant="quiet" disabled={busy} onClick={() => setPendingAction(null)}>
              Cancel
            </Button>
            <Button variant={modal?.variant || 'primary'} loading={busy} onClick={confirmModeration}>
              {modal?.confirm}
            </Button>
          </>
        }
      >
        <div className={styles.modalStack}>
          {pendingAction === 'remove' ? (
            <div className={styles.warningBox}>
              <TriangleAlert className={styles.warningIcon} size={18} aria-hidden="true" />
              <span>
                <strong>The author will be told this Spark broke community guidelines.</strong> Delivered
                copies are archived and the text leaves public view.
              </span>
            </div>
          ) : (
            <div className={styles.infoBox}>
              <span>
                The author receives your reason as a notification — a clear sentence helps more than a
                verdict.
              </span>
            </div>
          )}
          <Field label="Reason (optional)" hint="Sent to the author with the moderation notice.">
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                rows={3}
                maxLength={300}
                placeholder="e.g. Contains another person’s private details"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </Field>
        </div>
      </Modal>
    </div>
  );
}

/** Reports get their own tone so pending work always stands out. */
function reportTone(status) {
  if (status === 'PENDING') return 'scheduled';
  if (status === 'REVIEWED') return 'opened';
  if (status === 'ACTIONED') return 'delivered';
  if (status === 'ARCHIVED') return 'archived';
  return 'neutral';
}

export default AdminLetterDetail;
