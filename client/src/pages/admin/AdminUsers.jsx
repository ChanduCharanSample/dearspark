import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
  Trash2,
  TriangleAlert,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Avatar } from '../../components/ui/Avatar.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input, Select, Textarea } from '../../components/ui/Field.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Chip, StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import { cx } from '../../utils/cx.js';
import { formatDateShort, formatRelative } from '../../utils/dates.js';
import styles from './admin.module.css';

const STATUS_TABS = [
  { key: 'ALL', label: 'Everyone' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'DEACTIVATED', label: 'Deactivated' },
];

const PAGE_SIZE = 10;

function errorCopy(info) {
  if (info.status === 403) {
    return {
      title: 'Administrators only',
      message: 'Your account does not have permission to manage people on DearSpark.',
    };
  }
  return { title: 'We couldn’t load accounts', message: info.message };
}

export function AdminUsers() {
  const toast = useToast();
  const { user: me } = useAuth();

  const [status, setStatus] = useState('ALL');
  const [role, setRole] = useState('ALL');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Debounce the search box so typing doesn't hammer the API.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminApi.users({
          page,
          limit: PAGE_SIZE,
          q: query || undefined,
          role,
          status,
        });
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
  }, [page, query, role, status, tick]);

  // ── Confirm modals ──
  const [statusTarget, setStatusTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const closeStatusModal = () => {
    if (busy) return;
    setStatusTarget(null);
    setReason('');
  };

  const closeDeleteModal = () => {
    if (busy) return;
    setDeleteTarget(null);
    setConfirmText('');
  };

  const confirmStatusChange = async () => {
    if (!statusTarget) return;
    const next = statusTarget.status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE';
    setBusy(true);
    try {
      const res = await adminApi.updateUserStatus(statusTarget.id, {
        status: next,
        reason: reason.trim() || undefined,
      });
      toast.success(res?.message || (next === 'ACTIVE' ? 'Account reactivated.' : 'Account deactivated.'));
      setStatusTarget(null);
      setReason('');
      setTick((t) => t + 1);
    } catch (err) {
      toast.fromError(err);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await adminApi.deleteUser(deleteTarget.id);
      toast.success(res?.message || 'Account removed.');
      setDeleteTarget(null);
      setConfirmText('');
      setTick((t) => t + 1);
    } catch (err) {
      toast.fromError(err);
    } finally {
      setBusy(false);
    }
  };

  const hasFilters = Boolean(query) || status !== 'ALL' || role !== 'ALL';
  const clearFilters = () => {
    setSearch('');
    setQuery('');
    setStatus('ALL');
    setRole('ALL');
    setPage(1);
  };

  const items = data?.items || [];
  const pagination = data?.pagination;

  const renderBody = () => {
    if (loading && !data) {
      return (
        <div className={styles.tableWrap}>
          <div className={styles.skelRows} style={{ padding: '20px 18px' }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={44} radius={12} />
            ))}
          </div>
          <span className="sr-only" role="status">
            Loading accounts
          </span>
        </div>
      );
    }

    if (error && !data) {
      const copy = errorCopy(error);
      return (
        <EmptyState
          icon={Users}
          tone="error"
          title={copy.title}
          message={copy.message}
          action={
            <Button
              icon={RefreshCw}
              onClick={() => {
                setError(null);
                setTick((t) => t + 1);
              }}
            >
              Try again
            </Button>
          }
        />
      );
    }

    if (!items.length) {
      return (
        <EmptyState
          icon={hasFilters ? Search : Users}
          title={hasFilters ? 'No accounts match these filters' : 'No accounts yet'}
          message={
            hasFilters
              ? 'Try a different search term, or clear the filters to see everyone again.'
              : 'The moment someone joins DearSpark, their account appears here.'
          }
          action={
            hasFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null
          }
        />
      );
    }

    return (
      <>
        <div className={styles.tableWrap}>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <caption className="sr-only">DearSpark accounts, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Sparks</th>
                  <th scope="col">Joined</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((person) => {
                  const stats = person.stats || {};
                  const isMe = me?.id === person.id;
                  const deactivated = person.status === 'DEACTIVATED';

                  return (
                    <tr key={person.id}>
                      <td>
                        <span className={styles.cellMain}>
                          <Avatar name={person.name} size={38} />
                          <span className={styles.cellText}>
                            <Link className={styles.cellTitle} to={`/admin/users/${person.id}`}>
                              {person.name}
                            </Link>
                            <span className={styles.cellSub}>
                              {person.email}
                              {person.isEmailVerified ? ' · verified' : ' · unverified'}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td data-label="Role">
                        <Chip tone={person.role === 'ADMIN' ? 'gold' : 'quiet'} className={styles.roleChip}>
                          {person.role === 'ADMIN' ? 'Admin' : 'User'}
                        </Chip>
                      </td>
                      <td data-label="Status">
                        <StatusBadge
                          status={person.status}
                          label={deactivated ? 'Deactivated' : 'Active'}
                          tone={deactivated ? 'archived' : 'delivered'}
                        />
                      </td>
                      <td data-label="Sparks">
                        <span className={styles.cellText}>
                          <span className={styles.cellTitle}>{stats.total ?? 0}</span>
                          <span className={styles.cellSub}>{stats.scheduled ?? 0} scheduled</span>
                        </span>
                      </td>
                      <td data-label="Joined">
                        <span className={styles.cellText}>
                          <span className={styles.cellTitle}>{formatDateShort(person.createdAt)}</span>
                          <span className={styles.cellSub}>{formatRelative(person.createdAt)}</span>
                        </span>
                      </td>
                      <td>
                        <span className={styles.rowActions}>
                          <Link
                            to={`/admin/users/${person.id}`}
                            className={styles.iconBtn}
                            aria-label={`View ${person.name}`}
                            title="View account"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            disabled={isMe}
                            title={
                              isMe
                                ? 'You cannot change your own account'
                                : deactivated
                                  ? 'Reactivate account'
                                  : 'Deactivate account'
                            }
                            aria-label={
                              isMe
                                ? 'You cannot change your own account'
                                : `${deactivated ? 'Reactivate' : 'Deactivate'} ${person.name}`
                            }
                            onClick={() => {
                              setStatusTarget(person);
                              setReason('');
                            }}
                          >
                            {deactivated ? (
                              <UserCheck size={16} aria-hidden="true" />
                            ) : (
                              <UserX size={16} aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            className={cx(styles.iconBtn, styles.isDanger)}
                            disabled={isMe}
                            title={isMe ? 'You cannot delete your own account' : 'Delete account'}
                            aria-label={isMe ? 'You cannot delete your own account' : `Delete ${person.name}`}
                            onClick={() => {
                              setDeleteTarget(person);
                              setConfirmText('');
                            }}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination ? (
            <div className={styles.tableFoot}>
              <div className={styles.pagination}>
                <span className={styles.pageInfo}>
                  {pagination.total} {pagination.total === 1 ? 'account' : 'accounts'} · Page {pagination.page} of{' '}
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
        </div>

        {error ? (
          <div className={styles.infoBox} role="alert">
            <span>The last refresh failed: {error.message}</span>
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={() => setTick((t) => t + 1)}
            >
              Retry
            </Button>
          </div>
        ) : null}
      </>
    );
  };

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.pageHeadText}>
          <span className="eyebrow">People</span>
          <h1 className={styles.pageTitle}>Accounts</h1>
          <p className={styles.pageDesc}>
            Search, review and moderate every account on DearSpark. Deactivating an account signs it out of
            every device immediately.
          </p>
        </div>
        <div className={styles.headActions}>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            loading={loading}
            aria-label="Refresh the account list"
            onClick={() => setTick((t) => t + 1)}
          >
            Refresh
          </Button>
        </div>
      </header>

      <Reveal className={styles.stack}>
        <div className={styles.tabsRow}>
          <Tabs
            tabs={STATUS_TABS}
            value={status}
            onChange={(key) => {
              setStatus(key);
              setPage(1);
            }}
            ariaLabel="Filter accounts by status"
          />
        </div>

        <div className={styles.filters}>
          <div className={styles.searchBox}>
            <Field label="Search">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  type="search"
                  startIcon={Search}
                  placeholder="Name or email address…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              )}
            </Field>
          </div>

          <Field label="Role" className={styles.filterField}>
            {({ id }) => (
              <Select id={id} value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="ALL">Every role</option>
                <option value="USER">Users</option>
                <option value="ADMIN">Admins</option>
              </Select>
            )}
          </Field>
        </div>

        <div aria-busy={loading} className={styles.stack}>
          {renderBody()}
        </div>
      </Reveal>

      {/* ── Suspend / reactivate ── */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={closeStatusModal}
        title={
          statusTarget?.status === 'DEACTIVATED'
            ? `Reactivate ${statusTarget?.name}?`
            : `Deactivate ${statusTarget?.name}?`
        }
        description={
          statusTarget?.status === 'DEACTIVATED'
            ? 'They will be able to sign in and write Sparks again straight away.'
            : 'Every session ends immediately and they can no longer sign in.'
        }
        footer={
          <>
            <Button variant="quiet" onClick={closeStatusModal} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={statusTarget?.status === 'DEACTIVATED' ? 'primary' : 'danger'}
              loading={busy}
              onClick={confirmStatusChange}
            >
              {statusTarget?.status === 'DEACTIVATED' ? 'Reactivate' : 'Deactivate'}
            </Button>
          </>
        }
      >
        <div className={styles.modalStack}>
          <p className={styles.confirmLine}>
            <strong>{statusTarget?.name}</strong> · {statusTarget?.email}
          </p>
          <Field
            label="Reason (optional)"
            hint="Shared with the account as an in-app notice and an email."
          >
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

      {/* ── Delete ── */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={closeDeleteModal}
        title={`Delete ${deleteTarget?.name}?`}
        description="This removes the account and everything written from it."
        footer={
          <>
            <Button variant="quiet" onClick={closeDeleteModal} disabled={busy}>
              Keep account
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={confirmText.trim().toLowerCase() !== (deleteTarget?.email || '').toLowerCase()}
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
              <strong>This cannot be undone.</strong> The account, all of their Sparks, reactions,
              notifications and sessions are erased from DearSpark.
            </span>
          </div>
          <p className={styles.confirmLine}>
            Type <strong>{deleteTarget?.email}</strong> to confirm.
          </p>
          <Field label="Confirm email">
            {({ id }) => (
              <Input
                id={id}
                type="email"
                autoComplete="off"
                placeholder={deleteTarget?.email || ''}
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
            )}
          </Field>
        </div>
      </Modal>
    </div>
  );
}

export default AdminUsers;
