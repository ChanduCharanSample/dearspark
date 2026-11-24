import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Eye, Heart, Mail, RefreshCw, Search } from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input, Select } from '../../components/ui/Field.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { Chip, StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import { cx } from '../../utils/cx.js';
import { RECIPIENT_TYPES, STATUS } from '../../utils/constants.js';
import { formatDateShort, formatRelative } from '../../utils/dates.js';
import styles from './admin.module.css';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Any status' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'OPENED', label: 'Opened' },
  { value: 'ARCHIVED', label: 'Archived' },
];

const MODERATION_LABELS = {
  VISIBLE: 'Visible',
  ARCHIVED: 'Archived by moderators',
  REMOVED: 'Removed by moderators',
};

const PAGE_SIZE = 10;

function errorCopy(info) {
  if (info.status === 403) {
    return { title: 'Administrators only', message: 'Your account does not have permission to browse Sparks.' };
  }
  return { title: 'We couldn’t load Sparks', message: info.message };
}

export function AdminLetters() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('ALL');
  const [recipientType, setRecipientType] = useState('ALL');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // The API only searches titles once a query reaches two characters.
  useEffect(() => {
    const trimmed = search.trim();
    const timer = setTimeout(() => {
      setQuery(trimmed.length >= 2 ? trimmed : '');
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
        const res = await adminApi.letters({
          page,
          limit: PAGE_SIZE,
          q: query || undefined,
          status,
          recipientType,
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
  }, [page, query, status, recipientType, tick]);

  const items = data?.items || [];
  const pagination = data?.pagination;

  // The API ignores `recipientType`, so refine the page we already hold —
  // the note below only appears when that actually removes rows.
  const visible = recipientType === 'ALL' ? items : items.filter((l) => l.recipientType === recipientType);
  const refined = visible.length !== items.length;

  const hasFilters = Boolean(query) || status !== 'ALL' || recipientType !== 'ALL';
  const clearFilters = () => {
    setSearch('');
    setQuery('');
    setStatus('ALL');
    setRecipientType('ALL');
    setPage(1);
  };

  const timing = (letter) => {
    if (letter.status === 'SCHEDULED' && letter.scheduledFor) {
      return { value: formatDateShort(letter.scheduledFor), sub: `Sends ${formatRelative(letter.scheduledFor)}` };
    }
    if (letter.deliveredAt) {
      return { value: formatDateShort(letter.deliveredAt), sub: `Delivered ${formatRelative(letter.deliveredAt)}` };
    }
    if (letter.openedAt) {
      return { value: formatDateShort(letter.openedAt), sub: `Opened ${formatRelative(letter.openedAt)}` };
    }
    return { value: formatDateShort(letter.createdAt), sub: `Written ${formatRelative(letter.createdAt)}` };
  };

  const renderBody = () => {
    if (loading && !data) {
      return (
        <div className={styles.tableWrap}>
          <div className={styles.skelRows} style={{ padding: '20px 18px' }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={48} radius={12} />
            ))}
          </div>
          <span className="sr-only" role="status">
            Loading Sparks
          </span>
        </div>
      );
    }

    if (error && !data) {
      const copy = errorCopy(error);
      return (
        <EmptyState
          icon={Mail}
          tone="error"
          title={copy.title}
          message={copy.message}
          action={
            <Button icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
              Try again
            </Button>
          }
        />
      );
    }

    if (!visible.length) {
      return (
        <EmptyState
          icon={hasFilters ? Search : Mail}
          title={hasFilters ? 'No Sparks match these filters' : 'No Sparks yet'}
          message={
            hasFilters
              ? 'Nothing here matches — try a different status, recipient type or search term.'
              : 'As soon as someone seals a Spark it appears here, newest first.'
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
              <caption className="sr-only">Sealed Sparks, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Spark</th>
                  <th scope="col">Status</th>
                  <th scope="col">Authorship</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">Timing</th>
                  <th scope="col">Reactions</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((letter) => {
                  const when = timing(letter);
                  const meta = STATUS[letter.status] || { label: letter.status, tone: 'neutral' };

                  return (
                    <tr key={letter.id}>
                      <td>
                        <span className={styles.cellText}>
                          <Link className={styles.cellTitle} to={`/admin/letters/${letter.id}`}>
                            {letter.title || 'Untitled Spark'}
                          </Link>
                          <span className={styles.cellSub}>
                            {letter.excerpt ? `${letter.excerpt}…` : letter.categoryLabel}
                          </span>
                        </span>
                      </td>
                      <td data-label="Status">
                        <span className={styles.cellText}>
                          <StatusBadge status={letter.status} label={meta.label} tone={meta.tone} />
                          {letter.moderation && letter.moderation !== 'VISIBLE' ? (
                            <span
                              className={styles.cellSub}
                              style={{ color: 'var(--rose)' }}
                            >
                              {MODERATION_LABELS[letter.moderation] || letter.moderation}
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td data-label="Authorship">
                        {letter.isAuthorRedacted ? (
                          <Chip tone="gold" title="Author identity is withheld in list views">
                            Redacted
                          </Chip>
                        ) : (
                          <Chip title="Author identity is shown on the Spark’s detail page">Identified</Chip>
                        )}
                      </td>
                      <td data-label="Recipient">
                        <Chip>{letter.recipientType}</Chip>
                      </td>
                      <td data-label="Timing">
                        <span className={styles.cellText}>
                          <span className={styles.cellTitle}>{when.value}</span>
                          <span className={styles.cellSub}>{when.sub}</span>
                        </span>
                      </td>
                      <td data-label="Reactions">
                        <span className={cx(styles.cellTitle, styles.num)} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                          <Heart size={14} aria-hidden="true" style={{ color: 'var(--rose)' }} />
                          {letter.reactionTotal}
                        </span>
                      </td>
                      <td>
                        <span className={styles.rowActions}>
                          <Link
                            to={`/admin/letters/${letter.id}`}
                            className={styles.iconBtn}
                            aria-label={`Open ${letter.title || 'Untitled Spark'}`}
                            title="Open Spark"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </Link>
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
                  {pagination.total} {pagination.total === 1 ? 'Spark' : 'Sparks'} · Page {pagination.page} of{' '}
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

        {refined ? (
          <p className={styles.filterHint}>
            Refined on this page only — the API does not filter by recipient type yet, so pagination still
            counts every Spark.
          </p>
        ) : null}

        {error ? (
          <div className={styles.infoBox} role="alert">
            <span>The last refresh failed: {error.message}</span>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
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
          <span className="eyebrow">Content</span>
          <h1 className={styles.pageTitle}>Sparks</h1>
          <p className={styles.pageDesc}>
            Every letter written on DearSpark — private, scheduled and public alike. Open one to read it in
            full, review its reports and take moderation action.
          </p>
        </div>
        <div className={styles.headActions}>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            loading={loading}
            aria-label="Refresh the Spark list"
            onClick={() => setTick((t) => t + 1)}
          >
            Refresh
          </Button>
        </div>
      </header>

      <Reveal className={styles.stack}>
        <div className={styles.filters}>
          <div className={styles.searchBox}>
            <Field label="Search" hint="Matches titles — two characters minimum.">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  type="search"
                  startIcon={Search}
                  placeholder="Search by title…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              )}
            </Field>
          </div>

          <Field label="Status" className={styles.filterField}>
            {({ id }) => (
              <Select id={id} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Recipient" className={styles.filterField}>
            {({ id }) => (
              <Select
                id={id}
                value={recipientType}
                onChange={(e) => {
                  setRecipientType(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">Every recipient</option>
                {RECIPIENT_TYPES.map((type) => (
                  <option key={type.key} value={type.key}>
                    {type.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <div aria-busy={loading} className={styles.stack}>
          {renderBody()}
        </div>
      </Reveal>
    </div>
  );
}

export default AdminLetters;
