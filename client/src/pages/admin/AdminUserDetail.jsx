import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Copy,
  Flag,
  Heart,
  Inbox,
  KeyRound,
  RefreshCw,
  Trash2,
  TriangleAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Avatar } from '../../components/ui/Avatar.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input, Textarea } from '../../components/ui/Field.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Chip, StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import { STATUS } from '../../utils/constants.js';
import { formatDate, formatDateTime, formatRelative } from '../../utils/dates.js';
import styles from './admin.module.css';

const STATUS_ORDER = ['DRAFT', 'SCHEDULED', 'DELIVERED', 'OPENED', 'ARCHIVED'];

function errorCopy(info) {
  if (info.status === 404) {
    return {
      title: 'That account no longer exists',
      message: 'It may have been deleted while you were looking — the list is probably your next stop.',
    };
  }
  if (info.status === 403) {
    return { title: 'Administrators only', message: 'Your account does not have access to this record.' };
  }
  return { title: 'We couldn’t load this account', message: info.message };
}

export function AdminUserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);

  const [statusOpen, setStatusOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await adminApi.user(id);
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
    const value = data?.user?.id;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Account ID copied to your clipboard.');
    } catch {
      toast.error('Copying was blocked — select the ID and copy it manually.');
    }
  };

  const confirmStatusChange = async () => {
    if (!data?.user) return;
    const next = data.user.status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE';
    setBusy(true);
    try {
      const res = await adminApi.updateUserStatus(data.user.id, {
        status: next,
        reason: reason.trim() || undefined,
      });
      toast.success(res?.message || 'Account status updated.');
      setStatusOpen(false);
      setReason('');
      setTick((t) => t + 1);
    } catch (err) {
      toast.fromError(err);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!data?.user) return;
    setBusy(true);
    try {
      const res = await adminApi.deleteUser(data.user.id);
      toast.success(res?.message || 'Account removed.');
      navigate('/admin/users', { replace: true });
    } catch (err) {
      toast.fromError(err);
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingBlock}>
          <Skeleton width="220px" height={14} />
          <Skeleton width="340px" height={34} />
          <div className={styles.detail}>
            <div className={styles.skelPanel}>
              <Skeleton width="60%" height={18} />
              <Skeleton width="100%" height={92} radius={14} />
              <Skeleton width="90%" height={14} />
              <Skeleton width="76%" height={14} />
            </div>
            <div className={styles.skelPanel}>
              <Skeleton width="50%" height={18} />
              <Skeleton width="100%" height={60} radius={14} />
              <Skeleton width="84%" height={14} />
            </div>
          </div>
          <span className="sr-only" role="status">
            Loading account details
          </span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    const copy = errorCopy(error);
    return (
      <div className={styles.page}>
        <button type="button" className={styles.backLink} onClick={() => navigate('/admin/users')}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to accounts
        </button>
        <EmptyState
          icon={error.status === 404 ? Inbox : Flag}
          tone="error"
          title={copy.title}
          message={copy.message}
          action={
            error.status === 404 ? (
              <Button onClick={() => navigate('/admin/users')}>Back to accounts</Button>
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

  const { user, activity } = data;
  const lettersByStatus = activity.lettersByStatus || {};
  const breakdown = STATUS_ORDER.map((key) => ({ key, count: lettersByStatus[key] || 0 })).filter(
    (row) => row.count > 0,
  );
  const lettersTotal = breakdown.reduce((sum, row) => sum + row.count, 0);
  const isDeactivated = user.status === 'DEACTIVATED';

  const tiles = [
    { label: 'Sparks written', value: lettersTotal, icon: Activity },
    { label: 'Reactions given', value: activity.reactionsGiven, icon: Heart },
    { label: 'Reports filed', value: activity.reportsFiled, icon: Flag },
    { label: 'Active sessions', value: activity.activeSessions, icon: KeyRound },
  ];

  return (
    <div className={styles.page}>
      <button type="button" className={styles.backLink} onClick={() => navigate('/admin/users')}>
        <ArrowLeft size={15} aria-hidden="true" /> All accounts
      </button>

      <header className={styles.pageHead}>
        <div className={styles.identity}>
          <Avatar name={user.name} src={user.avatar} palette={user.avatarColor} size={64} />
          <div style={{ minWidth: 0 }}>
            <span className="eyebrow">Account</span>
            <h1 className={styles.identityName}>{user.name}</h1>
            <p className={styles.identityMeta}>{user.email}</p>
            <div className={styles.chipsRow} style={{ marginTop: 10 }}>
              <Chip tone={user.role === 'ADMIN' ? 'gold' : 'quiet'} className={styles.roleChip}>
                {user.role === 'ADMIN' ? 'Administrator' : 'Member'}
              </Chip>
              <StatusBadge
                status={user.status}
                label={isDeactivated ? 'Deactivated' : 'Active'}
                tone={isDeactivated ? 'archived' : 'delivered'}
              />
              <Chip tone={user.isEmailVerified ? 'gold' : 'quiet'}>
                {user.isEmailVerified ? 'Email verified' : 'Unverified email'}
              </Chip>
            </div>
          </div>
        </div>

        <div className={styles.headActions}>
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={() => setTick((t) => t + 1)}>
            Refresh
          </Button>
        </div>
      </header>

      <div className={styles.detail}>
        <div className={styles.detailMain}>
          <Reveal className="panel">
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Activity</h2>
                <p className={styles.cardNote}>Counts come from live documents, not cached totals.</p>
              </div>
            </div>

            <div className={styles.tileGrid}>
              {tiles.map((tile) => (
                <div key={tile.label} className={styles.tile}>
                  <p className={styles.tileHead}>
                    <span className={styles.tileIcon} aria-hidden="true">
                      <tile.icon size={13} />
                    </span>
                    {tile.label}
                  </p>
                  <p className={styles.tileValue}>{tile.value}</p>
                </div>
              ))}
            </div>

            <div className={styles.chipsRow} style={{ marginTop: 'var(--sp-4)' }}>
              {breakdown.length ? (
                breakdown.map((row) => (
                  <StatusBadge
                    key={row.key}
                    status={row.key}
                    label={`${STATUS[row.key].label} · ${row.count}`}
                    tone={STATUS[row.key].tone}
                  />
                ))
              ) : (
                <span className={styles.cardNote}>No Sparks written from this account yet.</span>
              )}
            </div>
          </Reveal>

          <Reveal className="panel" delay={0.05}>
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Recent Sparks</h2>
                <p className={styles.cardNote}>The last ten, newest first.</p>
              </div>
              <Link className={styles.sectionNote} to="/admin/letters">
                Browse all
              </Link>
            </div>

            {activity.recentLetters.length ? (
              <div className={styles.list}>
                {activity.recentLetters.map((letter) => (
                  <Link key={letter.id} to={`/admin/letters/${letter.id}`} className={styles.listItem}>
                    <span className={styles.listMain}>
                      <span className={styles.listTitle}>{letter.title || 'Untitled Spark'}</span>
                      <span className={styles.listSub}>
                        {formatDate(letter.createdAt)}
                        {letter.deliveredAt ? ` · delivered ${formatRelative(letter.deliveredAt)}` : ''}
                      </span>
                    </span>
                    <span className={styles.chipsRow}>
                      {letter.isAnonymous ? <Chip tone="gold">Anonymous</Chip> : null}
                      <StatusBadge
                        status={letter.status}
                        label={STATUS[letter.status]?.label || letter.status}
                        tone={STATUS[letter.status]?.tone}
                      />
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Inbox}
                title="No Sparks yet"
                message="This account hasn’t written anything — perhaps they joined to read first."
              />
            )}
          </Reveal>
        </div>

        <div className={styles.detailSide}>
          <Reveal className="panel" delay={0.08}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>Record</h2>
            </div>

            <div className={styles.metaList}>
              <div className={styles.metaRow}>
                <span className={styles.metaKey}>Joined</span>
                <span className={styles.metaValue}>{formatDate(user.createdAt)}</span>
              </div>
              <div className={styles.metaRow}>
                <span className={styles.metaKey}>Last sign-in</span>
                <span className={styles.metaValue}>
                  {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never signed in'}
                </span>
              </div>
              <div className={styles.metaRow}>
                <span className={styles.metaKey}>Role</span>
                <span className={styles.metaValue}>{user.role === 'ADMIN' ? 'Administrator' : 'Member'}</span>
              </div>
              <div className={styles.metaRow}>
                <span className={styles.metaKey}>Email</span>
                <span className={styles.metaValue}>
                  {user.isEmailVerified ? 'Verified' : 'Not verified'}
                </span>
              </div>
              <div className={styles.metaRow}>
                <span className={styles.metaKey}>Account ID</span>
                <span className={styles.metaValue}>
                  <span className={styles.idRow}>
                    <span className={styles.code} title={user.id}>
                      {user.id}
                    </span>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={copyId}
                      aria-label="Copy account ID"
                      title="Copy account ID"
                    >
                      <Copy size={15} aria-hidden="true" />
                    </button>
                  </span>
                </span>
              </div>
            </div>
          </Reveal>

          <Reveal className="panel" delay={0.12}>
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Account status</h2>
                <p className={styles.cardNote}>
                  {isDeactivated
                    ? 'This account is locked out of every session.'
                    : 'This account can sign in and write normally.'}
                </p>
              </div>
            </div>

            <div className={styles.actionGrid}>
              <Button
                variant={isDeactivated ? 'primary' : 'outline'}
                icon={isDeactivated ? UserCheck : UserX}
                onClick={() => {
                  setStatusOpen(true);
                  setReason('');
                }}
              >
                {isDeactivated ? 'Reactivate' : 'Deactivate'}
              </Button>
              <Button
                variant="danger"
                icon={Trash2}
                onClick={() => {
                  setDeleteOpen(true);
                  setConfirmText('');
                }}
              >
                Delete
              </Button>
            </div>

            <div className={styles.warningBox} style={{ marginTop: 'var(--sp-4)' }}>
              <TriangleAlert className={styles.warningIcon} size={18} aria-hidden="true" />
              <span>
                Deactivating ends every session and notifies the account. Deleting erases the account and
                all of its content permanently.
              </span>
            </div>
          </Reveal>
        </div>
      </div>

      {/* ── Status modal ── */}
      <Modal
        open={statusOpen}
        onClose={() => {
          if (!busy) setStatusOpen(false);
        }}
        title={isDeactivated ? `Reactivate ${user.name}?` : `Deactivate ${user.name}?`}
        description={
          isDeactivated
            ? 'They will be able to sign in and write Sparks again straight away.'
            : 'Every active session ends immediately and the account can no longer sign in.'
        }
        footer={
          <>
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => {
                setStatusOpen(false);
                setReason('');
              }}
            >
              Cancel
            </Button>
            <Button variant={isDeactivated ? 'primary' : 'danger'} loading={busy} onClick={confirmStatusChange}>
              {isDeactivated ? 'Reactivate' : 'Deactivate'}
            </Button>
          </>
        }
      >
        <div className={styles.modalStack}>
          <p className={styles.confirmLine}>
            <strong>{user.email}</strong>
          </p>
          <Field label="Reason (optional)" hint="Shared with the account as an in-app notice and an email.">
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                rows={3}
                maxLength={300}
                placeholder="e.g. Repeated abusive messages in Discover"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </Field>
        </div>
      </Modal>

      {/* ── Delete modal ── */}
      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!busy) setDeleteOpen(false);
        }}
        title={`Delete ${user.name}?`}
        description="This removes the account and everything written from it."
        footer={
          <>
            <Button variant="quiet" disabled={busy} onClick={() => setDeleteOpen(false)}>
              Keep account
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={confirmText.trim().toLowerCase() !== user.email.toLowerCase()}
              onClick={confirmDelete}
            >
              Delete forever
            </Button>
          </>
        }
      >
        <div className={styles.modalStack}>
          <div className={styles.warningBox}>
            <TriangleAlert className={styles.warningIcon} size={18} aria-hidden="true" />
            <span>
              <strong>This cannot be undone.</strong> The account, {lettersTotal} Sparks, reactions,
              notifications and sessions are erased from DearSpark.
            </span>
          </div>
          <p className={styles.confirmLine}>
            Type <strong>{user.email}</strong> to confirm.
          </p>
          <Field label="Confirm email">
            {({ id }) => (
              <Input id={id} type="email" autoComplete="off" placeholder={user.email} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
            )}
          </Field>
        </div>
      </Modal>
    </div>
  );
}

export default AdminUserDetail;
