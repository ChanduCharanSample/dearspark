import { escapeHtml } from '../utils/sanitize.js';

/**
 * Reusable DearSpark email templates.
 * Every template is a pure function returning `{ subject, html, text }`.
 * All interpolated values are HTML-escaped.
 */

const COLORS = {
  bg: '#070b18',
  panel: '#0d1326',
  paper: '#f7f1e3',
  paperInk: '#2b2620',
  gold: '#e8c07a',
  peach: '#f3b28a',
  ink: '#eef1fa',
  muted: '#93a0c0',
};

const wrap = (preheader, body) => `
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>DearSpark</title>
  </head>
  <body style="margin:0;padding:0;background:${COLORS.bg};font-family:'Segoe UI',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.bg};padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
          <tr><td style="text-align:center;padding-bottom:28px;">
            <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:.14em;color:${COLORS.gold};text-transform:uppercase;">
              ✦ DearSpark
            </div>
            <div style="font-size:12px;color:${COLORS.muted};letter-spacing:.08em;margin-top:6px;">
              Some words are too important for today.
            </div>
          </td></tr>
          <tr><td style="background:${COLORS.panel};border:1px solid rgba(232,192,122,.22);border-radius:16px;padding:36px 32px;">
            ${body}
          </td></tr>
          <tr><td style="text-align:center;padding:26px 8px 0;font-size:12px;color:${COLORS.muted};line-height:1.7;">
            A spark begins with a thought. A letter preserves it. Time gives it meaning.<br/>
            © ${new Date().getFullYear()} DearSpark · You received this because someone thought you should.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

const button = (href, label) => `
<a href="${escapeHtml(href)}" style="display:inline-block;margin-top:24px;padding:14px 30px;border-radius:999px;background:linear-gradient(135deg,${COLORS.gold},${COLORS.peach});color:#1a1408;text-decoration:none;font-weight:700;font-size:15px;letter-spacing:.02em;">
  ${escapeHtml(label)}
</a>`;

const heading = (text) => `
<h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:27px;line-height:1.3;color:${COLORS.ink};font-weight:600;">
  ${escapeHtml(text)}
</h1>`;

const paragraph = (text) => `
<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${COLORS.muted};">${text}</p>`;

const note = (text) => `
<p style="margin:22px 0 0;font-size:12.5px;line-height:1.7;color:#6f7ca0;border-top:1px dashed rgba(147,160,192,.25);padding-top:16px;">
  ${escapeHtml(text)}
</p>`;

/** The letter-shaped card used when an email carries a Spark. */
const paperCard = (title, excerpt, signature) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;background:${COLORS.paper};border-radius:10px;box-shadow:0 14px 34px rgba(0,0,0,.35);">
  <tr><td style="padding:26px 24px;">
    <div style="font-family:Georgia,serif;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#9a8f77;margin-bottom:10px;">A Spark ✦</div>
    <div style="font-family:Georgia,serif;font-size:20px;color:${COLORS.paperInk};margin-bottom:12px;">${escapeHtml(title)}</div>
    <div style="font-family:Georgia,serif;font-size:15px;line-height:1.85;color:#4a443a;white-space:pre-wrap;">${escapeHtml(excerpt)}</div>
    ${signature ? `<div style="font-family:'Segoe Script','Brush Script MT',cursive;font-size:18px;color:#6a5f49;margin-top:18px;">${escapeHtml(signature)}</div>` : ''}
  </td></tr>
</table>`;

// ─────────────────────────────────────────────────────────────
export function verifyEmailTemplate({ name, verifyUrl, expiresInHours = 24 }) {
  const subject = 'Welcome to DearSpark ✨ — verify your email';
  const html = wrap(
    'Verify your email to start writing Sparks.',
    `
      ${heading(`Welcome to DearSpark${name ? `, ${escapeHtml(name.split(' ')[0])}` : ''} ✨`)}
      ${paragraph('Verify your email to begin writing Sparks — letters that arrive exactly when they should.')}
      ${button(verifyUrl, 'Verify my email')}
      ${note(`This link expires in ${expiresInHours} hours. If the button doesn’t work, paste this into your browser: ${verifyUrl}`)}
    `,
  );
  const text = `Welcome to DearSpark!\n\nVerify your email to begin writing Sparks:\n${verifyUrl}\n\nThis link expires in ${expiresInHours} hours.`;
  return { subject, html, text };
}

export function passwordResetTemplate({ name, resetUrl }) {
  const subject = 'Reset your DearSpark password';
  const html = wrap(
    'Use this secure link to choose a new password.',
    `
      ${heading('A quiet hand, helping you back in')}
      ${paragraph(`Hello ${escapeHtml(name.split(' ')[0])}, we received a request to reset your DearSpark password.`)}
      ${button(resetUrl, 'Choose a new password')}
      ${note('This link is valid for 60 minutes and can be used once. If you didn’t request this, you can safely ignore this email — your password stays unchanged.')}
    `,
  );
  const text = `Reset your DearSpark password:\n${resetUrl}\n\nValid for 60 minutes, single use. If you didn’t request this, ignore this email.`;
  return { subject, html, text };
}

export function sparkDeliveredTemplate({ recipientName, letter, openUrl }) {
  const subject = `✦ Someone left you a Spark — “${letter.title}”`;
  const excerpt = letter.content.length > 420 ? `${letter.content.slice(0, 420)}…` : letter.content;
  const html = wrap(
    'A Spark has arrived for you.',
    `
      ${heading(`A Spark has arrived${recipientName ? `, ${escapeHtml(recipientName.split(' ')[0])}` : ''}`)}
      ${paragraph('Someone took the time to write something — and chose this exact moment for you to read it.')}
      ${paperCard(letter.title, excerpt, letter.isAnonymous ? '' : letter.signature)}
      ${button(openUrl, 'Open Spark')}
      ${note('Some words are too important for today. Take your time with this one.')}
    `,
  );
  const text = `A Spark has arrived for you.\n\n“${letter.title}”\n\n${excerpt}\n\nOpen it: ${openUrl}`;
  return { subject, html, text };
}

export function sparkScheduledTemplate({ letter, arrivalLabel }) {
  const subject = `Your Spark is sealed — arriving ${arrivalLabel}`;
  const html = wrap(
    'Your Spark is safely sealed and waiting.',
    `
      ${heading('Your words are safe now.')}
      ${paragraph(`We’ve sealed <strong style="color:${COLORS.gold}">“${escapeHtml(letter.title)}”</strong> and hidden it away for later.`)}
      <div style="margin-top:20px;padding:18px 20px;border-radius:12px;background:rgba(232,192,122,.08);border:1px solid rgba(232,192,122,.25);">
        <div style="font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:${COLORS.muted};">Your Spark will arrive on</div>
        <div style="font-family:Georgia,serif;font-size:22px;color:${COLORS.gold};margin-top:8px;">${escapeHtml(arrivalLabel)}</div>
      </div>
      ${paragraph('Until then, let time do its work.')}
      ${note('You can review or withdraw this Spark from your dashboard while it is still waiting.')}
    `,
  );
  const text = `Your words are safe now.\n\n“${letter.title}” will arrive on ${arrivalLabel}.\n\nUntil then, let time do its work.`;
  return { subject, html, text };
}

export function sparkArrivedForSelfTemplate({ letter, openUrl }) {
  const subject = `Your Spark has arrived ✦ “${letter.title}”`;
  const html = wrap(
    'The letter you wrote for this moment is ready.',
    `
      ${heading('The moment you wrote for has arrived')}
      ${paragraph('A Spark you sealed in the past is waiting to be opened.')}
      ${paperCard(letter.title, letter.content.slice(0, 420) + (letter.content.length > 420 ? '…' : ''), letter.signature)}
      ${button(openUrl, 'Open my Spark')}
      ${note('Time gave it meaning.')}
    `,
  );
  const text = `Your Spark has arrived: “${letter.title}”\n\nOpen it: ${openUrl}`;
  return { subject, html, text };
}

export function sparkPublishedTemplate({ letter, openUrl }) {
  const subject = `Your Spark is now discoverable ✨ — “${letter.title}”`;
  const excerpt = letter.content.length > 420 ? `${letter.content.slice(0, 420)}…` : letter.content;
  const html = wrap(
    'Your public Spark is now live.',
    `
      ${heading('Your words are out in the world')}
      ${paragraph('Your Spark has been published to <strong style="color:' + COLORS.gold + '">Sparks From Somewhere</strong> — a quiet place where people leave words for whoever needs them.')}
      ${paperCard(letter.title, excerpt, letter.isAnonymous ? '' : letter.signature)}
      ${button(openUrl, 'See the Discover feed')}
      ${note('Your identity is never shown. Readers can react, but they can never see who wrote this.')}
    `,
  );
  const text = `Your Spark “${letter.title}” is now live in the DearSpark Discover feed.\n\n${excerpt}\n\nSee it: ${openUrl}`;
  return { subject, html, text };
}

export function sparkOpenedTemplate({ senderName, letterTitle }) {
  const subject = 'Your Spark was just opened ✨';
  const html = wrap(
    'Someone opened the Spark you wrote.',
    `
      ${heading('Your Spark found its moment')}
      ${paragraph(`${escapeHtml(senderName)} — someone just opened <strong style="color:${COLORS.gold}">“${escapeHtml(letterTitle)}”</strong>. The words you trusted to time have been read.`)}
      ${note('We never tell you more than you’re allowed to know.')}
    `,
  );
  const text = `Someone just opened your Spark “${letterTitle}”.`;
  return { subject, html, text };
}

export function reactionTemplate({ letterTitle, reactionLabel, count }) {
  const subject = `Your public Spark is resonating ✨`;
  const html = wrap(
    'People are reacting to your Spark.',
    `
      ${heading('Your words are reaching people')}
      ${paragraph(`Your public Spark <strong style="color:${COLORS.gold}">“${escapeHtml(letterTitle)}”</strong> just received a new reaction — <strong>${escapeHtml(reactionLabel)}</strong>. It now has ${count} reaction${count === 1 ? '' : 's'}.`)}
      ${note('Anonymous Sparks never reveal who wrote them, or who reacted.')}
    `,
  );
  const text = `Your Spark “${letterTitle}” received a new reaction (${reactionLabel}). Total: ${count}.`;
  return { subject, html, text };
}

export function adminActionTemplate({ name, action, detail }) {
  const subject = 'An update about your DearSpark account';
  const html = wrap(
    'An update about your account.',
    `
      ${heading('An update about your account')}
      ${paragraph(`Hello ${escapeHtml(name.split(' ')[0])},`)}
      ${paragraph(`<strong>${escapeHtml(action)}</strong>${detail ? `<br/>${escapeHtml(detail)}` : ''}`)}
      ${note('If you believe this happened in error, reply to this email or contact support.')}
    `,
  );
  const text = `${action}${detail ? `\n${detail}` : ''}`;
  return { subject, html, text };
}

export default {
  verifyEmailTemplate,
  passwordResetTemplate,
  sparkDeliveredTemplate,
  sparkScheduledTemplate,
  sparkArrivedForSelfTemplate,
  sparkPublishedTemplate,
  sparkOpenedTemplate,
  reactionTemplate,
  adminActionTemplate,
};
