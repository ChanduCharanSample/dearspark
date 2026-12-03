import { CATEGORY_LABELS, LETTER_STATUS, REACTION_EMOJI, REACTION_LABELS, REACTION_TYPES } from './constants.js';

/**
 * Letter serializers — the privacy boundary of DearSpark.
 *
 * Three shapes exist on purpose:
 *   1. ownerView()      → the author (sees everything about their own letter)
 *   2. recipientView()  → the addressee (words only once actually delivered)
 *   3. publicView()     → the discover feed (NEVER any identity, ever)
 *
 * There is no "just don't render it" anywhere: fields that must stay private
 * are absent from the payload altogether.
 */

const emptyReactionSummary = () => ({
  total: 0,
  counts: Object.fromEntries(Object.values(REACTION_TYPES).map((t) => [t, 0])),
});

export function reactionSummary(letter, viewerReaction = null) {
  const counts = Object.fromEntries(Object.values(REACTION_TYPES).map((t) => [t, 0]));
  if (letter.reactionCounts instanceof Map) {
    for (const [type, value] of letter.reactionCounts.entries()) {
      if (type in counts) counts[type] = Number(value) || 0;
    }
  } else if (letter.reactionCounts && typeof letter.reactionCounts === 'object') {
    for (const [type, value] of Object.entries(letter.reactionCounts)) {
      if (type in counts) counts[type] = Number(value) || 0;
    }
  }
  return {
    total: Number(letter.reactionTotal) || Object.values(counts).reduce((a, b) => a + b, 0),
    counts,
    viewerReaction,
    labels: REACTION_LABELS,
    emojis: REACTION_EMOJI,
  };
}

/** What the author sees. Contains recipient details — NEVER sent to anyone else. */
export function ownerView(letter, extra = {}) {
  return {
    id: letter._id.toString(),
    viewer: 'owner',
    title: letter.title,
    content: letter.content,
    signature: letter.signature || '',
    category: letter.category,
    categoryLabel: CATEGORY_LABELS[letter.category] || letter.category,
    recipientType: letter.recipientType,
    recipientName: letter.recipientName || '',
    recipientEmail: letter.recipientEmail || null,
    hasRegisteredRecipient: Boolean(letter.recipient),
    deliveryType: letter.deliveryType,
    status: letter.status,
    scheduledFor: letter.scheduledFor,
    sealedAt: letter.sealedAt,
    deliveredAt: letter.deliveredAt,
    openedAt: letter.openedAt,
    isAnonymous: letter.isAnonymous,
    isPublic: letter.isPublic,
    // dual delivery (owner only)
    deliveryMode: letter.deliveryMode || 'IN_APP',
    hasShareLink: Boolean(letter.hasShareLink),
    shareLinkRevoked: Boolean(letter.shareTokenRevoked),
    shareTokenCreatedAt: letter.shareTokenCreatedAt ?? null,
    createdAt: letter.createdAt,
    updatedAt: letter.updatedAt,
    isMine: true,
    moderation: letter.moderation?.status && letter.moderation.status !== 'VISIBLE'
      ? { status: letter.moderation.status, reason: letter.moderation.reason }
      : null,
    reactions: reactionSummary(letter, extra.viewerReaction),
    openUrl: extra.openUrl,
  };
}

/** What an addressee sees. Content is only present once DELIVERED. */
export function recipientView(letter, extra = {}) {
  const readable = letter.isReadableByRecipient();
  return {
    id: letter._id.toString(),
    viewer: 'recipient',
    title: letter.title,
    content: readable ? letter.content : null,
    signature: readable ? letter.signature || '' : '',
    category: letter.category,
    categoryLabel: CATEGORY_LABELS[letter.category] || letter.category,
    recipientType: letter.recipientType,
    recipientName: letter.recipientName || '',
    // Sender identity is intentionally absent. Anonymous Sparks never reveal
    // a name; non-anonymous ones reveal only the signature the author wrote.
    fromLabel: letter.isAnonymous ? 'Anonymous' : (letter.signature ? '' : 'Someone who thought of you'),
    deliveryType: letter.deliveryType,
    status: letter.status,
    scheduledFor: letter.scheduledFor,
    deliveredAt: letter.deliveredAt,
    openedAt: letter.openedAt,
    createdAt: letter.createdAt,
    isAnonymous: letter.isAnonymous,
    isPublic: letter.isPublic,
    sealed: !readable,
    reactions: reactionSummary(letter, extra.viewerReaction),
  };
}

/**
 * The ONLY shape used by /api/discover and public detail endpoints.
 * No sender, no recipient, no emails, no ids of people, no metadata.
 */
export function publicView(letter, extra = {}) {
  const anonymous = letter.isAnonymous !== false;
  return {
    id: letter._id.toString(),
    title: letter.title,
    content: letter.content,
    // For anonymous Sparks even the author-chosen signature is withheld.
    signature: anonymous ? '' : letter.signature || '',
    authorLabel: anonymous ? 'Anonymous' : letter.signature || 'A dear soul',
    isAnonymous: anonymous,
    category: letter.category,
    categoryLabel: CATEGORY_LABELS[letter.category] || letter.category,
    publishedAt: letter.deliveredAt || letter.createdAt,
    reactions: reactionSummary(letter, extra.viewerReaction),
    // Nothing else. No sender. No recipient. No timestamps that could narrow
    // down a person. No internal state.
  };
}

/** Compact card used in the author's dashboard lists. */
export function ownerCard(letter) {
  return {
    id: letter._id.toString(),
    viewer: 'owner',
    title: letter.title,
    excerpt: (letter.content || '').slice(0, 180),
    category: letter.category,
    categoryLabel: CATEGORY_LABELS[letter.category] || letter.category,
    recipientType: letter.recipientType,
    recipientName: letter.recipientName || '',
    status: letter.status,
    deliveryType: letter.deliveryType,
    scheduledFor: letter.scheduledFor,
    deliveredAt: letter.deliveredAt,
    openedAt: letter.openedAt,
    createdAt: letter.createdAt,
    isAnonymous: letter.isAnonymous,
    isPublic: letter.isPublic,
    reactionTotal: Number(letter.reactionTotal) || 0,
    isOverdue: letter.status === LETTER_STATUS.SCHEDULED && letter.scheduledFor && new Date(letter.scheduledFor) <= new Date(),
  };
}

/** Compact card used in the recipient's inbox. */
export function recipientCard(letter) {
  return {
    id: letter._id.toString(),
    viewer: 'recipient',
    title: letter.title,
    category: letter.category,
    categoryLabel: CATEGORY_LABELS[letter.category] || letter.category,
    fromLabel: letter.isAnonymous ? 'Anonymous' : 'Someone who thought of you',
    status: letter.status,
    deliveredAt: letter.deliveredAt,
    openedAt: letter.openedAt,
    isNew: letter.status === LETTER_STATUS.DELIVERED,
    isAnonymous: letter.isAnonymous,
    isPublic: letter.isPublic,
  };
}

export default { ownerView, recipientView, publicView, ownerCard, recipientCard, reactionSummary };
