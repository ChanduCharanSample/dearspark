import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Inbox, Mail, Sparkles } from 'lucide-react';
import { lettersApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/index.js';
import { STATUS } from '../../utils/constants.js';
import { formatRelative } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, SkeletonCard } from '../../components/ui/Feedback.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import styles from './Received.module.css';

export default function Received() {
  useDocumentTitle('Received');
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const unreadOnly = searchParams.get('unread') === '1';

  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({
    loading: true,
    error: null,
    items: [],
    pagination: null,
    loadingMore: false,
  });
  const tokenRef = useRef(0);

  const { loading, error, items, pagination, loadingMore } = state;

  // `reloadKey` is a deliberate dependency: bumping it recreates this callback
  // so the fetch effect below re-runs (used by the error state's retry).
  const requestParams = useCallback(
    (page) => {
      const query = { view: 'inbox', page, limit: 12 };
      if (unreadOnly) query.unread = 'true';
      return query;
    },
    [unreadOnly, reloadKey],
  );

  useEffect(() => {
    const token = (tokenRef.current += 1);
    setState((prev) => ({ ...prev, loading: true, error: null }));

    lettersApi
      .list(requestParams(1))
      .then((res) => {
        if (tokenRef.current !== token) return;
        setState({
          loading: false,
          error: null,
          items: res?.items || [],
          pagination: res?.pagination || null,
          loadingMore: false,
        });
      })
      .catch((err) => {
        if (tokenRef.current !== token) return;
        setState((prev) => ({ ...prev, loading: false, error: toApiError(err) }));
      });

    return () => {
      tokenRef.current += 1;
    };
  }, [requestParams]);

  const loadMore = useCallback(async () => {
    if (!pagination?.hasMore || loadingMore) return;
    const token = tokenRef.current;
    const nextPage = pagination.page + 1;
    setState((prev) => ({ ...prev, loadingMore: true }));
    try {
      const res = await lettersApi.list(requestParams(nextPage));
      if (tokenRef.current !== token) return;
      setState((prev) => ({
        ...prev,
        items: [...prev.items, ...(res?.items || [])],
        pagination: res?.pagination || prev.pagination,
        loadingMore: false,
      }));
    } catch (err) {
      if (tokenRef.current !== token) return;
      setState((prev) => ({ ...prev, loadingMore: false }));
      toast.fromError(err, 'We couldn’t gather more Sparks just now.');
    }
  }, [pagination, loadingMore, requestParams, toast]);

  const toggleUnread = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    if (unreadOnly) next.delete('unread');
    else next.set('unread', '1');
    setSearchParams(next);
  }, [searchParams, unreadOnly, setSearchParams]);

  const discover = useCallback(() => navigate('/discover'), [navigate]);

  const total = pagination?.total;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <div className={styles.headingRow}>
            <h1 className={styles.title}>Received</h1>
            {typeof total === 'number' && !loading ? (
              <span className={styles.count}>
                {total} {total === 1 ? 'Spark' : 'Sparks'}
              </span>
            ) : null}
          </div>
          <p className={styles.subtitle}>Sparks that have arrived for you.</p>
        </div>

        <button
          type="button"
          className={cx(styles.toggle, unreadOnly && styles.toggleOn)}
          aria-pressed={unreadOnly}
          onClick={toggleUnread}
        >
          <Mail size={15} aria-hidden="true" />
          Unread only
        </button>
      </header>

      <section className={styles.results} aria-live="polite" aria-busy={loading || undefined}>
        <h2 className="sr-only">Your inbox</h2>

        {loading ? (
          <div className={styles.skeletons} aria-hidden="true">
            {Array.from({ length: 3 }).map((_, index) => (
              <SkeletonCard key={index} lines={2} />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            tone="error"
            title="We couldn’t open your inbox."
            message={error.message}
            action={
              <Button
                onClick={() => {
                  setReloadKey((key) => key + 1);
                }}
              >
                Try again
              </Button>
            }
          />
        ) : items.length === 0 ? (
          unreadOnly ? (
            <EmptyState
              icon={Inbox}
              title="Everything here has been read."
              message="Nothing is waiting unopened — a rather lovely place to be."
              action={
                <Button variant="primary" onClick={toggleUnread}>
                  Show every Spark
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Inbox}
              title="No Sparks have arrived yet."
              message="The ones written for you are on their way — they will appear here the moment they land."
              action={
                <Button icon={Sparkles} onClick={discover}>
                  Discover Sparks
                </Button>
              }
            />
          )
        ) : (
          <>
            <ul className={styles.list}>
              {items.map((item) => (
                <li className={cx(styles.item, item.isNew && styles.itemNew)} key={item.id}>
                  <span
                    className={cx(styles.dot, item.isNew && styles.dotNew)}
                    aria-hidden="true"
                  />
                  <div className={styles.body}>
                    <div className={styles.bodyTop}>
                      <h2 className={styles.itemTitle}>{item.title || 'Untitled Spark'}</h2>
                      <StatusBadge
                        status={item.status}
                        label={(STATUS[item.status] || {}).label}
                      />
                    </div>
                    <p className={styles.meta}>
                      <span className={styles.from}>
                        {item.fromLabel || 'Someone who thought of you'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={item.deliveredAt || undefined}>
                        {formatRelative(item.deliveredAt)}
                      </time>
                      {item.isNew ? <span className={styles.flag}>Waiting for you</span> : null}
                    </p>
                  </div>
                  <Link
                    className={item.isNew ? styles.open : styles.reopen}
                    to={`/open/${item.id}`}
                  >
                    {item.isNew ? 'Open Spark' : 'Read again'}
                  </Link>
                </li>
              ))}
            </ul>

            {pagination?.hasMore ? (
              <div className={styles.more}>
                <p className={styles.moreMeta}>
                  Showing {items.length} of {pagination.total}
                </p>
                <Button variant="outline" loading={loadingMore} onClick={loadMore}>
                  See more Sparks
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
