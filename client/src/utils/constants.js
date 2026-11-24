/**
 * Shared display vocabulary — mirrors the backend's enums exactly.
 * (server/src/utils/constants.js is the source of truth.)
 */

export const CATEGORIES = [
  { key: 'FUTURE_ME', label: 'Future Me', hint: 'A letter that waits for you.', icon: 'clock' },
  { key: 'SOMEONE_SPECIAL', label: 'Someone Special', hint: 'For the person on your mind.', icon: 'heart' },
  { key: 'FRIEND', label: 'Friend', hint: 'Words for the one who gets it.', icon: 'users' },
  { key: 'FAMILY', label: 'Family', hint: 'For the people you come from.', icon: 'home' },
  { key: 'BIRTHDAY', label: 'Birthday', hint: 'Arrives with the candles.', icon: 'cake' },
  { key: 'GRADUATION', label: 'Graduation', hint: 'For the day the caps fly.', icon: 'award' },
  { key: 'ANNIVERSARY', label: 'Anniversary', hint: 'Marking a day that matters.', icon: 'rings' },
  { key: 'ENCOURAGEMENT', label: 'Encouragement', hint: 'A hand on the shoulder.', icon: 'sprout' },
  { key: 'APOLOGY', label: 'Apology', hint: 'The words that come late, but count.', icon: 'feather' },
  { key: 'THANK_YOU', label: 'Thank You', hint: 'Gratitude, delivered.', icon: 'gift' },
  { key: 'DREAM', label: 'Dream', hint: 'A promise to yourself.', icon: 'star' },
  { key: 'ANONYMOUS', label: 'Anonymous', hint: 'No name attached.', icon: 'moon' },
  { key: 'CUSTOM', label: 'Custom', hint: 'Your words, your rules.', icon: 'pen' },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

export const RECIPIENT_TYPES = [
  { key: 'SELF', label: 'Future Me', hint: 'It arrives in your own inbox, when the moment is right.' },
  { key: 'PERSON', label: 'Someone Specific', hint: 'Addressed to a person by name and email.' },
  { key: 'ANONYMOUS', label: 'Anonymous', hint: 'An unaddressed thought, kept for later.' },
  { key: 'PUBLIC', label: 'Public Spark', hint: 'Published to the Discover world — anonymously by default.' },
];

export const RECIPIENT_MAP = Object.fromEntries(RECIPIENT_TYPES.map((r) => [r.key, r]));

export const STATUS = {
  DRAFT: { label: 'Draft', tone: 'draft' },
  SCHEDULED: { label: 'Scheduled', tone: 'scheduled' },
  DELIVERED: { label: 'Delivered', tone: 'delivered' },
  OPENED: { label: 'Opened', tone: 'opened' },
  ARCHIVED: { label: 'Archived', tone: 'archived' },
};

export const REACTIONS = [
  { key: 'FELT_THIS', emoji: '❤️', label: 'Felt this' },
  { key: 'BEAUTIFUL', emoji: '✨', label: 'Beautiful' },
  { key: 'HOPE', emoji: '🤍', label: 'Sending hope' },
  { key: 'KEEP_GOING', emoji: '🌱', label: 'Keep going' },
];

export const REPORT_REASONS = [
  { key: 'harassment', label: 'Harassment' },
  { key: 'inappropriate', label: 'Inappropriate content' },
  { key: 'spam', label: 'Spam' },
  { key: 'personal_information', label: 'Personal information' },
  { key: 'harmful', label: 'Harmful content' },
  { key: 'other', label: 'Something else' },
];

/** Delivery presets for step 4 of the wizard. */
export function buildDeliveryPresets(now = new Date()) {
  const at = (dayOffset, hour = 9, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  return [
    { key: 'INSTANT', label: 'Send Now', hint: 'Delivered the moment you seal it.', date: null },
    { key: 'TOMORROW', label: 'Tomorrow', hint: 'First thing in the morning.', date: at(1, 9) },
    { key: 'NEXT_WEEK', label: 'Next Week', hint: 'A little room to breathe.', date: at(7, 9) },
    { key: 'NEXT_MONTH', label: 'Next Month', hint: 'Same date, thirty days on.', date: new Date(now.getFullYear(), now.getMonth() + 1, now.getDate(), 9) },
    { key: 'FUTURE_ME', label: 'One Year From Today', hint: 'For the person you’re becoming.', date: at(365, 9) },
    { key: 'CUSTOM', label: 'Custom Date & Time', hint: 'You choose the exact moment.', date: null },
  ];
}

/** Nice labels for the wizard's occasion shortcuts. */
export const OCCASION_PRESETS = [
  { key: 'BIRTHDAY', label: 'Birthday' },
  { key: 'GRADUATION', label: 'Graduation' },
  { key: 'ANNIVERSARY', label: 'Anniversary' },
];
