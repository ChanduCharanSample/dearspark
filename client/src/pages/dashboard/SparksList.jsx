import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Clock, Feather, FileText, Gift, MailOpen, PenLine, Search, Sparkles } from 'lucide-react';
import { lettersApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebouncedValue, useDocumentTitle } from '../../hooks/index.js';
import { CATEGORIES } from '../../utils/constants.js';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input, Select } from '../../components/ui/Field.jsx';
import { EmptyState, SkeletonCard } from '../../components/ui/Feedback.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { LetterCard } from '../../components/letters/LetterCard.jsx';
import styles from './SparksList.module.css';

const TABS = [
  { key: 'all', label: 'All', icon: Sparkles },
  { key: 'drafts', label: 'Drafts', icon: FileText, status: 'DRAFT', countKey: 'drafts' },
  { key: 'scheduled', label: 'Scheduled', icon: Clock, status: 'SCHEDULED', countKey: 'scheduled' },
  { key: 'delivered', label: 'Delivered', icon: Gift, status: 'DELIVERED' },
  { key: 'opened', label: 'Opened', icon: MailOpen, status: 'OPENED' },
  { key: 'anonymous', label: 'Anonymous', icon: Feather, anonymous: true },
];

const EMPTY_BY_TAB = {
  all: {
    title: 'Your first Spark is waiting to be written.',
    message: 'Everything you seal will gather here — drafts, waiting words and the ones already flown.',
  },
  drafts: {
    title: 'No half-finished words here.',
    message: 'Anything you begin but have not sealed yet will rest here, safe and unsent.',
  },
  scheduled: {
    title: 'Nothing is waiting in time yet.',
    message: 'Seal a Spark for a moment down the road and it will bide its time here until then.',
  },
  delivered: {
    title: 'No Sparks have arrived yet.',
    message: 'Once a Spark reaches the person it was written for, it will land in this list.',
  },
  opened: {
    title: 'You haven’t opened a Spark yet.',
    message: 'Sparks that have been read to the last word are kept here.',
  },
  anonymous: {
    title: 'You haven’t written anything anonymously yet.',
    message: 'Write without a name attached and it will live here, quietly.',
  },
};

export default function SparksList() {
  useDocumentTitle('My Sparks');
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedTab = searchParams.get('tab');
  const tabKey = TABS.some((tab) => tab.key === requestedTab) ? requestedTab : 'all';
  const category = searchParams.get('category') || '';
  const urlQuery = searchParams.get('q') || '';

  const [searchInput, setSearchInput] = useState(urlQuery);
  const debouncedQuery = useDebouncedValue(searchInput.trim(), 400);
  const [counts, setCounts] = useState(null);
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
  // Mirrors `requestParams`: only meaningful searches count as filters.
  const hasFilters = Boolean((debouncedQuery.length >= 2 ? debouncedQuery : '') || category);

  // Keep the address bar honest: what has been typed is what can be shared.
  useEffect(() => {
    const current = searchParams.get('q') || '';
    if (current === debouncedQuery) return undefined;
    const next = new URLSearchParams(searchParams);
    if (debouncedQuery) next.set('q', debouncedQuery);
    else next.delete('q');
    setSearchParams(next, { replace: true });
    return undefined;
  }, [debouncedQuery, searchParams, setSearchParams]);

  // `reloadKey` is a deliberate dependency: bumping it recreates this callback
  // so the fetch effect below re-runs (used by the error state's retry).
  const requestParams = useCallback(
    (page) => {
      const query = { view: 'sent', page, limit: 12 };
      const config = TABS.find((tab) => tab.key === tabKey);
      if (config?.status) query.status = config.status;
      if (config?.anonymous) query.anonymous = 'true';
      if (category) query.category = category;
      if (debouncedQuery.length >= 2) query.q = debouncedQuery;
      return query;
    },
    [tabKey, category, debouncedQuery, reloadKey],
  );

  // Fetch page one whenever the filters change. Stale responses are dropped.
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

  // Tab counts are cheap (one overview call, cached for the visit).
  useEffect(() => {
    let cancelled = false;
    lettersApi
      .overview()
      .then((data) => {
        if (!cancelled) setCounts(data);
      })
      .catch(() => {
        /* counts are a nicety — the list still works without them */
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const onTabChange = useCallback(
    (key) => {
      const next = new URLSearchParams(searchParams);
      if (key === 'all') next.delete('tab');
      else next.set('tab', key);
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  const onCategoryChange = useCallback(
    (event) => {
      const value = event.target.value;
      const next = new URLSearchParams(searchParams);
      if (value) next.set('category', value);
      else next.delete('category');
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchInput('');
    setSearchParams(new URLSearchParams());
  }, [setSearchParams]);

  const writeSpark = useCallback(() => navigate('/write'), [navigate]);

  const tabDefs = useMemo(
    () =>
      TABS.map((tab) => ({
        key: tab.key,
        label: tab.label,
        icon: tab.icon,
        count: tab.countKey && counts ? counts[tab.countKey] : undefined,
      })),
    [counts],
  );

  const total = pagination?.total;
  const subtitle = loading
    ? 'Gathering your Sparks…'
    : typeof total === 'number'
      ? `${total} ${total === 1 ? 'Spark' : 'Sparks'} — every word you’ve sealed, gathered in one place.`
      : 'Every word you’ve sealed, gathered in one place.';

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className={styles.title}>My Sparks</h1>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        <Button icon={PenLine} onClick={writeSpark}>
          Write a Spark
        </Button>
      </header>

      <Tabs tabs={tabDefs} value={tabKey} onChange={onTabChange} ariaLabel="My Sparks filters" />

      <div className={styles.controls}>
        <Field className={styles.searchField} label="Search">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="search"
              startIcon={Search}
              placeholder="A title you remember…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          )}
        </Field>

        <Field className={styles.categoryField} label="Occasion">
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={category}
              onChange={onCategoryChange}
            >
              <option value="">All occasions</option>
              {CATEGORIES.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        {hasFilters ? (
          <Button variant="quiet" className={styles.clear} onClick={clearFilters}>
            Clear filters
          </Button>
        ) : null}
      </div>

      <section className={styles.results} aria-live="polite" aria-busy={loading || undefined}>
        <h2 className="sr-only">Your Sparks</h2>

        {loading ? (
          <div className={styles.grid} aria-hidden="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} lines={3} />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            tone="error"
            title="We couldn’t gather your Sparks."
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
          hasFilters ? (
            <EmptyState
              title="No Sparks match that search."
              message="Try another word, or clear the filters and wander through everything you have written."
              action={
                <Button variant="primary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              title={EMPTY_BY_TAB[tabKey].title}
              message={EMPTY_BY_TAB[tabKey].message}
              action={
                <Button icon={PenLine} onClick={writeSpark}>
                  Write a Spark
                </Button>
              }
            />
          )
        ) : (
          <>
            <div className={styles.grid}>
              {items.map((letter, index) => (
                <LetterCard key={letter.id} letter={letter} index={index} />
              ))}
            </div>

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
