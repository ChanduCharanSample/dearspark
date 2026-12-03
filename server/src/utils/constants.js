/**
 * Shared domain constants — the vocabulary of DearSpark.
 * Kept in one place so the API and tests agree on every enum.
 */

export const ROLES = Object.freeze(['USER', 'ADMIN']);

export const USER_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  DEACTIVATED: 'DEACTIVATED',
});

export const LETTER_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SCHEDULED: 'SCHEDULED',
  DELIVERED: 'DELIVERED',
  OPENED: 'OPENED',
  ARCHIVED: 'ARCHIVED',
});

export const RECIPIENT_TYPES = Object.freeze({
  /** A letter to your future self. */
  SELF: 'SELF',
  /** A letter addressed to a specific person (name + email). */
  PERSON: 'PERSON',
  /** An unaddressed, anonymous thought kept for later. */
  ANONYMOUS: 'ANONYMOUS',
  /** Published to the public "Sparks From Somewhere" world. */
  PUBLIC: 'PUBLIC',
});

export const DELIVERY_TYPES = Object.freeze({
  INSTANT: 'INSTANT',
  SCHEDULED: 'SCHEDULED',
});

/** How a sealed Spark reaches its recipient — orthogonal to WHEN. */
export const DELIVERY_MODES = Object.freeze({
  /** Only a registered recipient's in-app inbox. */
  IN_APP: 'IN_APP',
  /** Only an unlisted shareable link; recipient needs no account. */
  PRIVATE_LINK: 'PRIVATE_LINK',
  /** Both in-app inbox AND private link; one letter, one delivery. */
  BOTH: 'BOTH',
});

export const CATEGORIES = Object.freeze([
  'FUTURE_ME',
  'SOMEONE_SPECIAL',
  'FRIEND',
  'FAMILY',
  'BIRTHDAY',
  'GRADUATION',
  'ANNIVERSARY',
  'ENCOURAGEMENT',
  'APOLOGY',
  'THANK_YOU',
  'DREAM',
  'ANONYMOUS',
  'CUSTOM',
]);

export const CATEGORY_LABELS = Object.freeze({
  FUTURE_ME: 'Future Me',
  SOMEONE_SPECIAL: 'Someone Special',
  FRIEND: 'Friend',
  FAMILY: 'Family',
  BIRTHDAY: 'Birthday',
  GRADUATION: 'Graduation',
  ANNIVERSARY: 'Anniversary',
  ENCOURAGEMENT: 'Encouragement',
  APOLOGY: 'Apology',
  THANK_YOU: 'Thank You',
  DREAM: 'Dream',
  ANONYMOUS: 'Anonymous',
  CUSTOM: 'Custom',
});

export const REACTION_TYPES = Object.freeze({
  FELT_THIS: 'FELT_THIS', // ❤️
  BEAUTIFUL: 'BEAUTIFUL', // ✨
  HOPE: 'HOPE', // 🤍
  KEEP_GOING: 'KEEP_GOING', // 🌱
});

export const REACTION_EMOJI = Object.freeze({
  FELT_THIS: '❤️',
  BEAUTIFUL: '✨',
  HOPE: '🤍',
  KEEP_GOING: '🌱',
});

export const REACTION_LABELS = Object.freeze({
  FELT_THIS: 'Felt this',
  BEAUTIFUL: 'Beautiful',
  HOPE: 'Sending hope',
  KEEP_GOING: 'Keep going',
});

export const REPORT_REASONS = Object.freeze([
  'harassment',
  'inappropriate',
  'spam',
  'personal_information',
  'harmful',
  'other',
]);

export const REPORT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  REVIEWED: 'REVIEWED',
  DISMISSED: 'DISMISSED',
  ACTIONED: 'ACTIONED',
  ARCHIVED: 'ARCHIVED',
});

export const MODERATION_STATUS = Object.freeze({
  VISIBLE: 'VISIBLE',
  ARCHIVED: 'ARCHIVED',
  REMOVED: 'REMOVED',
});

export const NOTIFICATION_TYPES = Object.freeze({
  EMAIL_VERIFIED: 'EMAIL_VERIFIED',
  SPARK_SCHEDULED: 'SPARK_SCHEDULED',
  SPARK_DELIVERED: 'SPARK_DELIVERED',
  SPARK_OPENED: 'SPARK_OPENED',
  SPARK_RECEIVED: 'SPARK_RECEIVED',
  REACTION: 'REACTION',
  PASSWORD_RESET: 'PASSWORD_RESET',
  ADMIN_ACTION: 'ADMIN_ACTION',
  WELCOME: 'WELCOME',
});

/** Limit for one delivery batch, so a huge backlog never blocks the event loop. */
export const DELIVERY_BATCH_SIZE = 50;

export const PAGE_SIZE = 12;
