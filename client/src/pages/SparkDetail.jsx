import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Archive, ArrowLeft, Clock, Pencil, PenLine, Send, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { lettersApi } from '../api/index.js';
import { toApiError } from '../api/client.js';
import { useDocumentTitle } from '../hooks/index.js';
import { formatDate, formatDateTime, formatRelative } from '../utils/dates.js';
import { CATEGORY_MAP, REACTIONS, RECIPIENT_MAP, STATUS } from '../utils/constants.js';
import { Button } from '../components/ui/Button.jsx';
import { Field, Input, Textarea } from '../components/ui/Field.jsx';
import { EmptyState, SkeletonCard } from '../components/ui/Feedback.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Chip, StatusBadge } from '../components/ui/StatusBadge.jsx';
import { Countdown } from '../components/letters/Countdown.jsx';
import styles from './SparkDetail.module.css';

/** Who this Spark is for — or who it came from, seen from the other side. */
function describeRecipient(letter) {
  if (letter.viewer === 'recipient') return letter.fromLabel || 'Someone who thought of you';
  if (letter.recipientName) return letter.recipientName;
  if (letter.recipientType === 'SELF') return 'Future you';
  if (letter.recipientType === 'PUBLIC') return 'The Discover world';
  if (letter.recipientType === 'ANONYMOUS') return 'Unaddressed';
  return RECIPIENT_MAP[letter.recipientType]?.label || 'Someone dear';
}

function ConfirmDialog({
  open,
  title,
  description,
  children,
  confirmLabel,
  tone = 'primary',
  busy = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            Not yet
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}

export default function SparkDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { isVerified } = useAuth();

  const [reloadKey, setReloadKey] = useState(0);
  const [letter, setLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [nudgeVerify, setNudgeVerify] = useState(false);
  const [formError, setFormError] = useState(null);
  const [form, setForm] = useState({ title: '', content: '', signature: '' });

  useDocumentTitle(letter?.title || 'Your Spark');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailure(null);

    lettersApi
      .get(id)
      .then((data) => {
        if (cancelled) return;
        // A letter meant for me that hasn't been read belongs on the opening
        // stage — sealed or merely not opened yet, /sparks/:id is not its home.
        if (data?.viewer === 'recipient' && (data.sealed || data.status === 'DELIVERED')) {
          navigate(`/open/${id}`, { replace: true });
          return;
        }
        setLetter(data);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setFailure(toApiError(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, reloadKey, navigate]);

  const closeDialog = useCallback(() => setDialog(null), []);

  const openEdit = useCallback(() => {
    setForm({
      title: letter?.title || '',
      content: letter?.content || '',
      signature: letter?.signature || '',
    });
    setFormError(null);
    setDialog('edit');
  }, [letter]);

  const saveEdit = useCallback(async () => {
    setBusy(true);
    setFormError(null);
    try {
      const updated = await lettersApi.update(id, {
        title: form.title,
        content: form.content,
        signature: form.signature,
      });
      setLetter((prev) => (prev ? { ...prev, ...updated } : updated));
      setDialog(null);
      toast.success('Saved. Your words are safe.');
    } catch (err) {
      const apiError = toApiError(err);
      if (apiError.status === 422 || apiError.details || apiError.code === 'NOT_EDITABLE') {
        setFormError(apiError.message);
      } else {
        toast.fromError(err, 'We couldn’t save your changes just now.');
      }
    } finally {
      setBusy(false);
    }
  }, [id, form, toast]);

  const runAction = useCallback(
    async (kind) => {
      setBusy(true);
      try {
        if (kind === 'withdraw') {
          await lettersApi.remove(id);
          toast.success('Withdrawn. Those words never left home.');
          navigate('/dashboard/sparks');
          return;
        }
        if (kind === 'archive') {
          await lettersApi.archive(id);
          toast.success('Archived. It rests now, out of the way.');
          navigate('/dashboard/sparks');
          return;
        }
        // seal / send now
        await lettersApi.seal(id, { deliveryType: 'INSTANT' });
        setDialog(null);
        toast.spark('Your words are safe now.');
        setReloadKey((key) => key + 1);
      } catch (err) {
        const apiError = toApiError(err);
        if (apiError.code === 'EMAIL_NOT_VERIFIED') {
          setDialog(null);
          setNudgeVerify(true);
          toast.error(apiError.message || 'Verify your email address before sealing Sparks.');
        } else if (apiError.status === 422 || apiError.details) {
          setDialog(null);
          toast.fromError(err, 'Your Spark needs a little more before it can be sealed.');
        } else {
          toast.fromError(err, 'That didn’t go through. Try once more.');
        }
      } finally {
        setBusy(false);
      }
    },
    [id, navigate, toast],
  );

  /* ── Loading ─────────────────────────────────────────── */
  if (loading) {
    return (
      <div className={styles.page} aria-busy="true">
        <div className={styles.headSkeleton}>
          <SkeletonCard lines={2} />
        </div>
        <SkeletonCard lines={5} />
        <span className="sr-only" role="status">
          Opening your Spark…
        </span>
      </div>
    );
  }

  /* ── Failures ────────────────────────────────────────── */
  if (failure) {
    const missing =
      failure.status === 404 ||
      failure.code === 'NOT_FOUND' ||
      failure.code === 'NOT_DELIVERED';

    if (missing) {
      return (
        <div className={styles.page}>
          <EmptyState
            icon={Archive}
            title="This Spark has drifted away."
            message="It may have been withdrawn, deleted, or it was never yours to see."
            action={
              <Button variant="primary" onClick={() => navigate('/dashboard/sparks')}>
                Back to My Sparks
              </Button>
            }
          />
        </div>
      );
    }

    return (
      <div className={styles.page}>
        <EmptyState
          tone="error"
          title="We couldn’t open this Spark."
          message={failure.message}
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
      </div>
    );
  }

  if (!letter) return null;

  const status = letter.status;
  const statusMeta = STATUS[status] || STATUS.DRAFT;
  const isOwner = letter.viewer !== 'recipient';
  const sealable = status === 'DRAFT' || status === 'SCHEDULED';
  const arrived = status === 'DELIVERED' || status === 'OPENED';
  const showVerify = isOwner && sealable && (isVerified === false || nudgeVerify);
  const categoryLabel = letter.categoryLabel || CATEGORY_MAP[letter.category]?.label || letter.category;
  const recipientLabel = describeRecipient(letter);

  const metaParts = [];
  if (letter.createdAt) metaParts.push(`Written ${formatRelative(letter.createdAt)}`);
  if (status === 'SCHEDULED' && letter.scheduledFor) {
    metaParts.push(`Scheduled for ${formatDateTime(letter.scheduledFor)}`);
  }
  if (letter.deliveredAt) metaParts.push(`Delivered ${formatDateTime(letter.deliveredAt)}`);
  if (letter.openedAt) metaParts.push(`Opened ${formatDateTime(letter.openedAt)}`);
  if (!isOwner) metaParts.push(`From ${recipientLabel}`);

  const reactionRows = letter.reactions?.total > 0
    ? REACTIONS.map((reaction) => ({
        ...reaction,
        count: Number(letter.reactions.counts?.[reaction.key]) || 0,
      })).filter((reaction) => reaction.count > 0)
    : [];

  return (
    <div className={styles.page}>
      <Link to="/dashboard/sparks" className={styles.back}>
        <ArrowLeft size={15} aria-hidden="true" />
        Back to My Sparks
      </Link>

      <header className={styles.head}>
        <div className={styles.chips}>
          <StatusBadge status={status} label={statusMeta.label} />
          <Chip tone="gold">{categoryLabel}</Chip>
          {letter.isPublic ? <Chip tone="peach">Public</Chip> : null}
          {letter.isAnonymous ? <Chip>Anonymous</Chip> : null}
          {letter.isMine ? <Chip tone="gold">Yours</Chip> : null}
        </div>

        <h1 className={styles.title}>{letter.title || 'Untitled Spark'}</h1>

        <p className={styles.metaLine}>
          {metaParts.map((part, index) => (
            <span className={styles.metaPart} key={`${index}-${part}`}>
              {index > 0 ? (
                <span className={styles.metaDot} aria-hidden="true">
                  ·
                </span>
              ) : null}
              {part}
            </span>
          ))}
        </p>
      </header>

      {letter.moderation ? (
        <section className={styles.moderation} role="status">
          <ShieldAlert size={18} aria-hidden="true" />
          <p>
            <strong>A moderator has acted on this Spark.</strong>{' '}
            {letter.moderation.reason
              ? `The note reads: “${letter.moderation.reason}.”`
              : 'It is no longer shown to the wider world — your copy stays here with you.'}
          </p>
        </section>
      ) : null}

      {showVerify ? (
        <section className={styles.verifyStrip} role="status">
          <ShieldCheck size={18} aria-hidden="true" />
          <p>
            Sealing asks us to know it is really you — one click and everything after that is ready
            to fly.{' '}
            <Link to="/verify-email" className={styles.verifyLink}>
              Verify your email
            </Link>
          </p>
        </section>
      ) : null}

      {/* ── Scheduled: the countdown ─────────────────────── */}
      {status === 'SCHEDULED' ? (
        <section className={styles.countdownPanel} aria-labelledby="countdown-title">
          <span className={styles.countdownGlow} aria-hidden="true" />
          <div className={styles.countdownHead}>
            <p className="eyebrow" id="countdown-title">
              Waiting in time
            </p>
            <Countdown target={letter.scheduledFor} label="Your Spark will arrive on" />
            <p className={styles.arrivalDate}>{formatDate(letter.scheduledFor)}</p>
          </div>

          <div className={styles.actions}>
            <Button variant="outline" icon={Pencil} onClick={openEdit}>
              Edit Spark
            </Button>
            <Button variant="primary" icon={Send} onClick={() => setDialog('sendNow')}>
              Send it now
            </Button>
            <Button variant="quiet" icon={Trash2} onClick={() => setDialog('withdraw')}>
              Withdraw
            </Button>
          </div>
        </section>
      ) : null}

      {/* ── Draft: still yours to shape ──────────────────── */}
      {status === 'DRAFT' ? (
        <section className={styles.draftPanel} aria-labelledby="draft-title">
          <div>
            <p className="eyebrow" id="draft-title">
              Not sealed yet
            </p>
            <p className={styles.draftText}>
              These words are still only yours. Keep writing, or seal it now and let time carry it.
            </p>
          </div>
          <div className={styles.actions}>
            <Button variant="primary" icon={PenLine} onClick={() => navigate(`/write?draft=${letter.id}`)}>
              Continue writing
            </Button>
            <Button icon={Send} onClick={() => setDialog('seal')}>
              Seal it now
            </Button>
          </div>
        </section>
      ) : null}

      {/* ── Arrived: the words on paper ──────────────────── */}
      {arrived ? (
        <>
          {isOwner && status === 'DELIVERED' ? (
            <p className={styles.awaitingNote}>
              <Clock size={15} aria-hidden="true" />
              Delivered {formatRelative(letter.deliveredAt)} — still waiting to be opened.
            </p>
          ) : null}

          <article className={styles.paper}>
            <header className={styles.paperHead}>
              <span className={styles.paperSide}>{isOwner ? 'For' : 'From'}</span>
              <span className={styles.paperName}>{recipientLabel}</span>
              <span className={styles.paperDate}>
                {formatDate(letter.deliveredAt || letter.createdAt)}
              </span>
            </header>

            <div className="letter-prose">{letter.content}</div>

            {letter.signature ? <p className={styles.signature}>— {letter.signature}</p> : null}
          </article>

          {reactionRows.length > 0 ? (
            <section className={styles.reactions} aria-label="How readers reacted">
              <p className={styles.reactionsTitle}>
                Felt {letter.reactions.total} {letter.reactions.total === 1 ? 'time' : 'times'}
              </p>
              <ul className={styles.reactionList}>
                {reactionRows.map((reaction) => (
                  <li className={styles.reaction} key={reaction.key}>
                    <span aria-hidden="true">{reaction.emoji}</span>
                    <span>{reaction.label}</span>
                    <strong>{reaction.count}</strong>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {isOwner ? (
            <div className={styles.actions}>
              <Button variant="quiet" icon={Archive} onClick={() => setDialog('archive')}>
                Archive
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {/* ── The words themselves, while still waiting ────── */}
      {sealable ? (
        <section className={styles.preview} aria-label="Your words">
          <p className="eyebrow">
            {status === 'DRAFT' ? 'What you’ve written so far' : 'Your sealed words'}
          </p>
          {letter.content ? (
            <>
              <div className="letter-prose">{letter.content}</div>
              {letter.signature ? <p className={styles.signatureMuted}>— {letter.signature}</p> : null}
            </>
          ) : (
            <p className={styles.emptyWords}>Nothing is written yet — the page is waiting for you.</p>
          )}
        </section>
      ) : null}

      {/* ── Dialogs ──────────────────────────────────────── */}
      <Modal
        open={dialog === 'edit'}
        onClose={closeDialog}
        title="Edit your Spark"
        description="A scheduled Spark can still be changed right up to the moment it arrives."
        size="lg"
        footer={
          <>
            <Button variant="quiet" onClick={closeDialog} disabled={busy}>
              Not now
            </Button>
            <Button variant="primary" loading={busy} onClick={saveEdit}>
              Save changes
            </Button>
          </>
        }
      >
        <div className={styles.form}>
          {formError ? (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          ) : null}

          <Field label="Title" required>
            {({ id: fieldId, describedBy }) => (
              <Input
                id={fieldId}
                aria-describedby={describedBy}
                data-autofocus
                maxLength={200}
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              />
            )}
          </Field>

          <Field label="Your words" hint="Plain text, exactly as it will be read.">
            {({ id: fieldId, describedBy }) => (
              <Textarea
                id={fieldId}
                aria-describedby={describedBy}
                rows={9}
                value={form.content}
                onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
              />
            )}
          </Field>

          <Field label="Signature" hint="Optional — a name at the foot of the letter.">
            {({ id: fieldId, describedBy }) => (
              <Input
                id={fieldId}
                aria-describedby={describedBy}
                maxLength={120}
                value={form.signature}
                onChange={(event) => setForm((prev) => ({ ...prev, signature: event.target.value }))}
              />
            )}
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={dialog === 'sendNow'}
        title="Send this Spark now?"
        description="It leaves the moment you say so — no more edits after that."
        confirmLabel="Send it now"
        busy={busy}
        onClose={closeDialog}
        onConfirm={() => runAction('sendNow')}
      >
        <p className={styles.confirmText}>
          Scheduled for {formatDateTime(letter.scheduledFor)}. Sending now delivers it to{' '}
          {recipientLabel} straight away.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'seal'}
        title="Seal this Spark?"
        description="Sealing locks the words and sends them on their way."
        confirmLabel="Seal it"
        busy={busy}
        onClose={closeDialog}
        onConfirm={() => runAction('seal')}
      >
        <p className={styles.confirmText}>
          Once sealed, it arrives right away and can no longer be edited.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'withdraw'}
        title={status === 'DRAFT' ? 'Delete this draft?' : 'Withdraw this Spark?'}
        description={
          status === 'DRAFT'
            ? 'Those words will be gone for good — there is no copy anywhere else.'
            : 'It will never arrive. The words are erased rather than delivered.'
        }
        confirmLabel={status === 'DRAFT' ? 'Delete it' : 'Withdraw it'}
        tone="danger"
        busy={busy}
        onClose={closeDialog}
        onConfirm={() => runAction('withdraw')}
      >
        <p className={styles.confirmText}>
          {status === 'DRAFT'
            ? 'Anything you have written here will be lost.'
            : `Scheduled for ${formatDateTime(letter.scheduledFor)}. Withdrawing deletes it for good.`}
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'archive'}
        title="Archive this Spark?"
        description="It stays yours, tucked away out of the everyday list."
        confirmLabel="Archive it"
        busy={busy}
        onClose={closeDialog}
        onConfirm={() => runAction('archive')}
      >
        <p className={styles.confirmText}>
          Archived Sparks stop appearing in My Sparks, but the words remain readable whenever you
          look for them.
        </p>
      </ConfirmDialog>
    </div>
  );
}
