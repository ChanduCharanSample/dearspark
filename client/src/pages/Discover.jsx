import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Compass, PenLine, RefreshCw, Sparkles } from 'lucide-react';
import { discoverApi, lettersApi } from '../api/index.js';
import { toApiError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useDocumentTitle } from '../hooks/index.js';
import { Button } from '../components/ui/Button.jsx';
import { Select } from '../components/ui/Field.jsx';
import { EmptyState, SkeletonCard } from '../components/ui/Feedback.jsx';
import { Reveal } from '../components/motion/Motion.jsx';
import { TiltCard } from '../components/motion/TiltCard.jsx';
import { SparkPaperCard } from '../components/discover/SparkPaperCard.jsx';
import { SparkDetailModal } from '../components/discover/SparkDetailModal.jsx';
import { ReportModal } from '../components/discover/ReportModal.jsx';
import { cx } from '../utils/cx.js';
import s from './Discover.module.css';

const PAGE_SIZE = 12;

const SORTS = [
  { key: 'recent', label: 'Latest' },
  { key: 'loved', label: 'Most loved' },
  { key: 'quiet', label: 'Quiet ones' },
];

const FALLBACK_TITLE = 'Sparks From Somewhere';
const FALLBACK_SUBTITLE = 'Words written by people who chose not to sign their name.';

/** Optimistic reaction maths — mirrors what the API will answer. */
function optimisticReactions(current, type) {
  const previous = current?.viewerReaction || null;
  const counts = { ...(current?.counts || {}) };
  let total = Number(current?.total) || 0;
  let viewer = previous;

  if (previous === type) {
    counts[type] = Math.max(0, (Number(counts[type]) || 0) - 1);
    total = Math.max(0, total - 1);
    viewer = null;
  } else if (previous) {
    counts[previous] = Math.max(0, (Number(counts[previous]) || 0) - 1);
    counts[type] = (Number(counts[type]) || 0) + 1;
    viewer = type;
  } else {
    counts[type] = (Number(counts[type]) || 0) + 1;
    total += 1;
    viewer = type;
  }

  return { ...current, counts, total, viewerReaction: viewer };
}

export default function Discover() {
  useDocumentTitle(FALLBACK_TITLE);

  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [meta, setMeta] = useState(null);
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('recent');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reporting, setReporting] = useState(false);

  const itemsRef = useRef(items);
  const pendingRef = useRef(new Set());

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  /* ── The feed ─────────────────────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);

    discoverApi
      .list({ page: 1, limit: PAGE_SIZE, category: category || undefined, sort })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items || []);
        setPagination(res.pagination || null);
        if (res.meta) setMeta(res.meta);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(toApiError(err));
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [category, sort, refreshKey]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !pagination?.hasMore) return;
    setLoadingMore(true);
    try {
      const res = await discoverApi.list({
        page: pagination.page + 1,
        limit: pagination.limit || PAGE_SIZE,
        category: category || undefined,
        sort,
      });
      setItems((prev) => [...prev, ...(res.items || [])]);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      toast.fromError(err, 'We couldn’t gather more Sparks just now.');
    } finally {
      setLoadingMore(false);
    }
  }, [category, loadingMore, pagination, sort, toast]);

  /* ── Deep-linked reading room ─────────────────────────── */
  useEffect(() => {
    if (!id) {
      setDetail(null);
      return undefined;
    }

    const cached = itemsRef.current.find((spark) => spark.id === id);
    if (cached) {
      setDetail(cached);
      return undefined;
    }

    let cancelled = false;
    setDetail(null);
    setDetailLoading(true);

    discoverApi
      .get(id)
      .then((spark) => {
        if (!cancelled) setDetail(spark);
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(toApiError(err).message || 'That Spark has drifted away.');
        navigate('/discover', { replace: true });
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, navigate, toast]);

  const patchSpark = useCallback((sparkId, reactions) => {
    setItems((list) => list.map((item) => (item.id === sparkId ? { ...item, reactions } : item)));
    setDetail((current) => (current && current.id === sparkId ? { ...current, reactions } : current));
  }, []);

  /* ── Reactions: optimistic, forgiving, guest-aware ────── */
  const handleReact = useCallback(
    async (type) => {
      if (!isAuthenticated) {
        toast.info('Sign in to leave a reaction.');
        return;
      }

      const spark = detail;
      if (!spark || pendingRef.current.has(spark.id)) return;

      const sparkId = spark.id;
      const snapshot = spark.reactions;
      pendingRef.current.add(sparkId);
      patchSpark(sparkId, optimisticReactions(snapshot, type));

      try {
        const res = await lettersApi.react(sparkId, type);
        if (res?.reactions) patchSpark(sparkId, res.reactions);
      } catch (err) {
        const apiErr = toApiError(err);
        patchSpark(sparkId, snapshot);
        if (apiErr.status === 401 || apiErr.code === 'UNAUTHENTICATED') {
          toast.info('Sign in to leave a reaction.');
        } else {
          toast.fromError(err, 'That reaction couldn’t be saved.');
        }
      } finally {
        pendingRef.current.delete(sparkId);
      }
    },
    [detail, isAuthenticated, patchSpark, toast],
  );

  /* ── Reports ──────────────────────────────────────────── */
  const submitReport = useCallback(
    async ({ reason, description }) => {
      if (!detail) return;
      setReporting(true);
      try {
        const res = await lettersApi.report(detail.id, {
          reason,
          ...(description ? { description } : {}),
        });
        setReportOpen(false);
        toast.success(res?.message || 'Thank you. Our moderators will take a look.');
      } catch (err) {
        const apiErr = toApiError(err);
        if (apiErr.code === 'ALREADY_REPORTED') {
          setReportOpen(false);
          toast.info(apiErr.message);
        } else if (apiErr.status === 401 || apiErr.code === 'UNAUTHENTICATED') {
          setReportOpen(false);
          toast.info('Sign in to report a Spark.');
        } else {
          toast.fromError(err, 'Your report couldn’t be sent.');
        }
      } finally {
        setReporting(false);
      }
    },
    [detail, toast],
  );

  const categories = meta?.categories || [];
  const writeTarget = isAuthenticated ? '/write' : '/register';

  return (
    <div className={s.page}>
      <header className={s.header}>
        <span className={s.headerOrb} aria-hidden="true" />
        <p className="eyebrow">Discover</p>
        <h1 className={s.title}>{meta?.title || FALLBACK_TITLE}</h1>
        <p className={s.subtitle}>{meta?.subtitle || FALLBACK_SUBTITLE}</p>
        <div className={s.headerRule} aria-hidden="true">
          <span />
        </div>
        {pagination?.total ? (
          <p className={s.headerCount}>
            <Sparkles size={13} aria-hidden="true" />
            {pagination.total.toLocaleString()} {pagination.total === 1 ? 'Spark' : 'Sparks'}, written and let go
          </p>
        ) : null}
      </header>

      <div className={s.filters}>
        <div className={s.pills} role="group" aria-label="Filter Sparks by category">
          <button
            type="button"
            className={cx(s.pill, category === '' && s.pillOn)}
            aria-pressed={category === ''}
            onClick={() => setCategory('')}
          >
            All
          </button>
          {categories.map((item) => (
            <button
              key={item.key}
              type="button"
              className={cx(s.pill, category === item.key && s.pillOn)}
              aria-pressed={category === item.key}
              onClick={() => setCategory(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className={s.sortWrap}>
          <label className={s.sortLabel} htmlFor="discover-sort">
            Sort
          </label>
          <Select
            id="discover-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            className={s.sortSelect}
          >
            {SORTS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <section className={s.feed} aria-labelledby="feed-title">
        <h2 id="feed-title" className="sr-only">
          Published Sparks
        </h2>

        {status === 'loading' ? (
          <div className={s.grid}>
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : status === 'error' ? (
          <EmptyState
            tone="error"
            icon={RefreshCw}
            title="The sky went quiet for a moment."
            message={error?.message || 'We couldn’t reach the Sparks. Check your connection and try again.'}
            action={
              <Button icon={RefreshCw} onClick={() => setRefreshKey((key) => key + 1)}>
                Try again
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="The world is quiet for now."
            message="Write the first Spark someone needs."
            action={
              <Button icon={PenLine} onClick={() => navigate(writeTarget)}>
                {isAuthenticated ? 'Write a Spark' : 'Start writing'}
              </Button>
            }
            secondaryAction={
              <Button variant="quiet" onClick={() => setRefreshKey((key) => key + 1)}>
                Refresh the feed
              </Button>
            }
          />
        ) : (
          <>
            <div className={s.grid}>
              {items.map((spark, index) => (
                <Reveal key={spark.id} className={s.cardWrap} delay={Math.min(index, 5) * 0.06}>
                  <TiltCard className={s.cardTilt} max={3.5}>
                    <SparkPaperCard spark={spark} onOpen={(item) => navigate(`/discover/${item.id}`)} />
                  </TiltCard>
                </Reveal>
              ))}
            </div>

            <div className={s.feedFoot}>
              {pagination?.hasMore ? (
                <>
                  <Button variant="outline" icon={Compass} loading={loadingMore} onClick={loadMore}>
                    Load more Sparks
                  </Button>
                  <p className={s.count}>
                    Showing {items.length} of {pagination.total}
                  </p>
                </>
              ) : (
                <p className={s.count}>You’ve reached the end of the quiet — for now.</p>
              )}
            </div>
          </>
        )}
      </section>

      <SparkDetailModal
        spark={detail}
        loading={detailLoading}
        open={Boolean(id)}
        onClose={() => navigate('/discover')}
        onReact={handleReact}
        onReport={() => setReportOpen(true)}
      />

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={submitReport}
        submitting={reporting}
      />
    </div>
  );
}
