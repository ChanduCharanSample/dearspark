import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Mail, Clock3 } from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { Field, Input, Textarea } from '../components/ui/Field.jsx';
import { PageTransition } from '../components/motion/Motion.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useDocumentTitle } from '../hooks/index.js';
import { RECIPIENT_TYPES } from '../utils/constants.js';
import { FaqSection } from '../components/faq/FaqSection.jsx';
import s from './StaticPage.module.css';

const CONTACT_EMAIL = 'sparkhub.solutions5@gmail.com';

const ROUTES = {
  about: '/about',
  how: '/how-it-works',
  privacy: '/privacy',
  terms: '/terms',
  contact: '/contact',
};

const NAV_LABELS = {
  about: 'About',
  how: 'How it works',
  privacy: 'Privacy',
  terms: 'Terms',
  contact: 'Contact',
};

/* ══════════════════════════════════════════════════════════════
   Real copy — no placeholders, no lorem.
   ══════════════════════════════════════════════════════════════ */
const PAGES = {
  about: {
    eyebrow: 'About DearSpark',
    title: 'Some words are too important for today.',
    lede: 'DearSpark is a place for the sentences you keep postponing — a quiet room where a message can wait without being forgotten.',
    sections: [
      {
        id: 'story',
        heading: 'It started with a note that was never sent',
        paragraphs: [
          'The first Spark was written at twenty to two in the morning, to someone who was asleep, about something that could not wait until morning — and yet could not be said at twenty to two in the morning either. It sat in a drafts folder for two years, and then it quietly expired there.',
          'That felt like a small tragedy. Not because the message was perfect, but because it was true. Truth shouldn’t have to arrive in the exact second it shows up.',
          'So we built the opposite of a drafts folder: a place where a message waits on purpose, with a date on it, held by something sturdier than your memory.',
        ],
      },
      {
        id: 'philosophy',
        heading: 'A spark begins with a thought. A letter preserves it. Time gives it meaning.',
        quote: 'Waiting is not delay. It is intention, with a date on it.',
        paragraphs: [
          'Every Spark follows the same three-part arc. A thought arrives uninvited — sharp, specific, worth keeping. Writing it down turns that thought into a letter, with all the care a letter deserves. Then you choose the one thing most messaging apps never let you choose: when.',
          'Not every word should arrive immediately. Some need a year of distance. Some need a birthday. Some need just enough delay that the person reading them hears your voice instead of your urgency.',
        ],
      },
      {
        id: 'beliefs',
        heading: 'What we believe',
        items: [
          'A message should outlive the mood it was written in.',
          'Waiting, done on purpose, is a form of care.',
          'Some thoughts are truer without a name attached — anonymity can be honesty.',
          'What you write is correspondence, not content. We keep it like it.',
          'Time is a collaborator, not an obstacle.',
        ],
      },
      {
        id: 'who',
        heading: 'Who writes Sparks',
        paragraphs: [
          'People who draft long messages at night and delete them before sending. People marking a birthday they won’t be in the same room for. People who want to hand their future self a reminder on a difficult morning. People with something kind to say to a stranger, who would rather not take a bow for it.',
          'If that sounds like you, the page is already open.',
        ],
      },
    ],
  },

  how: {
    eyebrow: 'How it works',
    title: 'Five steps between a thought and a moment.',
    lede: 'Nothing is rushed. You write once — DearSpark keeps the rest, down to the minute you chose.',
    sections: [
      {
        id: 'write',
        heading: '1. Write it while it’s true',
        paragraphs: [
          'Open a blank page and let it come out rough. There is no audience yet: a Spark starts as yours alone, saved as you type, invisible to everyone else.',
          'Write for one person, or for yourself in a year, or for no one in particular. The only requirement is that you mean it.',
        ],
      },
      {
        id: 'address',
        heading: '2. Choose who it’s for',
        paragraphs: ['Four ways to address a Spark, and you can change your mind until you seal it:'],
        items: RECIPIENT_TYPES.map((type) => ({ label: type.label, text: type.hint })),
      },
      {
        id: 'when',
        heading: '3. Decide when it should be heard',
        paragraphs: [
          'Send it now, tomorrow morning, next week, next month, a year from today — or pick an exact date and time yourself. The moment you choose becomes part of the letter: it is not just delivery, it is context.',
          'While it waits, the Spark carries a live countdown. You can watch it if you like. Most people don’t check until the day itself.',
        ],
      },
      {
        id: 'seal',
        heading: '4. Seal it',
        paragraphs: [
          'Sealing locks in the moment. Until the moment of delivery you can still come back and change the words, or withdraw the Spark entirely — that freedom is deliberate.',
          'Once it arrives, it arrives exactly as written. No last edits, no take-backs. That is the whole promise.',
        ],
      },
      {
        id: 'receive',
        heading: '5. Wait, then receive it',
        paragraphs: [
          'When the time comes, the letter is delivered by email with its opening lines and a link to the full text, which opens on warm paper — the way it was written.',
          'The person reading it can answer with a reaction: felt this, beautiful, sending hope, keep going. Small words, but you will know it landed.',
        ],
        quote: 'Nothing to remember. That is rather the point.',
      },
    ],
  },

  privacy: {
    eyebrow: 'Privacy',
    title: 'Your letters are yours. Even from us.',
    lede: 'A plain account of what we store, who can see it, and what we will never do with it.',
    sections: [
      {
        id: 'store',
        heading: 'What we store',
        items: [
          { label: 'Your account', text: 'Your name, your email address, and your password — stored only as a salted hash, which we cannot read.' },
          { label: 'Your letters', text: 'Titles, text, signatures, delivery times, and the category you chose.' },
          { label: 'Addresses you choose', text: 'If you write to a specific person, we hold their name and email for as long as delivery requires — nothing more.' },
          { label: 'Reactions and reports', text: 'The gentle responses readers leave, and any report filed, so moderators can act on it.' },
        ],
        paragraphs: [
          'We do not run advertising trackers, we do not build advertising profiles, and we do not sell, rent, or trade your information with anyone.',
        ],
      },
      {
        id: 'readers',
        heading: 'Who can read your letters',
        paragraphs: [
          'Only you — and, once it has arrived, the person it was written for. Nobody at DearSpark opens your mail out of curiosity.',
          'Moderators read the text of a letter only when there is a reason to: a report from a reader, or an abuse review. Even then, an anonymous Spark stays anonymous. Our moderation view withholds the author identity for anything published anonymously, and abuse is handled at the level of the content and the account, not the name.',
        ],
      },
      {
        id: 'admins',
        heading: 'What admins can and cannot see',
        items: [
          { label: 'They can', text: 'See titles and short excerpts to keep the platform running, and read a letter in full while reviewing a report or a credible abuse case.' },
          { label: 'They can', text: 'See account basics — name, email, status — for accounts whose Sparks are not published anonymously, when a review requires it.' },
          { label: 'They cannot', text: 'See who wrote an anonymous Spark. That link exists in our database so abuse can still be actioned, but it is never shown in the moderation interface.' },
          { label: 'They cannot', text: 'Read your password (we couldn’t, even if we wanted to), and they do not browse private letters without a moderation reason.' },
        ],
      },
      {
        id: 'anonymity',
        heading: 'Anonymity, precisely',
        paragraphs: [
          'Choosing Anonymous hides your name from everyone: readers, recipients, and moderators. What remains is the bare minimum needed to keep the room safe — enough to stop the same account causing harm repeatedly, never enough to put a name beside a public Spark.',
          'On the Discover feed, identity fields are removed before the page is ever built. There is no signature, no timestamp that narrows a person down, and no route back to the writer.',
        ],
      },
      {
        id: 'emails',
        heading: 'About email',
        paragraphs: [
          'Delivery emails carry the first few lines of the letter and a link to the rest. If you are writing to someone else’s inbox, they will see that opening excerpt there — choose the first sentence accordingly.',
          'We send transactional email only: verification, delivery, password reset, and the occasional note that your Spark resonated. No newsletters unless you ask for one.',
        ],
      },
      {
        id: 'choices',
        heading: 'Your choices',
        paragraphs: [
          'You can edit or withdraw any Spark that has not arrived yet. You can ask us to close your account and remove what we are able to remove — just write to us and we will confirm what happens to letters already delivered.',
          'If this policy ever changes in a way that matters, we will say so plainly, at the top of this page and in your inbox.',
        ],
      },
    ],
  },

  terms: {
    eyebrow: 'Terms',
    title: 'A few agreements, written like a person.',
    lede: 'The ground rules for using DearSpark — especially for what appears in Discover, where your words meet people you have never met.',
    sections: [
      {
        id: 'short',
        heading: 'The short version',
        items: [
          'Be kind. Be honest. Don’t use DearSpark to hurt, harass, deceive, or exploit anyone.',
          'Don’t publish anything illegal, threatening, hateful, or sexually abusive — and never content involving a minor.',
          'Don’t spam, don’t impersonate, don’t scrape or overload the service.',
          'You keep everything you write. We keep only what delivering it requires.',
        ],
      },
      {
        id: 'account',
        heading: 'Your account',
        paragraphs: [
          'You are responsible for what happens under your account, so keep your password to yourself. You must be old enough to form a binding agreement in your country to use DearSpark.',
          'Tell us if something looks wrong with your account. We would rather hear from you than guess.',
        ],
      },
      {
        id: 'guidelines',
        heading: 'Community guidelines for public Sparks',
        paragraphs: [
          'Publishing to Discover is optional, and it comes with a responsibility: your words will be read by strangers on a difficult day. Keep them worth reading.',
        ],
        items: [
          'No personal information — yours, or anyone else’s. No full names, addresses, phone numbers, or handles in a public Spark.',
          'No targeting a private individual. If a Spark is clearly about one identifiable person, it does not belong in Discover.',
          'No harassment, threats, hate, or content meant to humiliate.',
          'No spam, promotion, or links to selling things.',
          'If you are unsure whether something is appropriate, leave it private — a private Spark has no audience at all.',
        ],
      },
      {
        id: 'use',
        heading: 'Acceptable use',
        paragraphs: [
          'Use DearSpark like a guest in someone else’s home: no automated access, no scraping, no reverse engineering, no interfering with other people’s delivery, no reselling our service, and nothing unlawful sent through your account.',
        ],
      },
      {
        id: 'moderation',
        heading: 'Moderation and enforcement',
        paragraphs: [
          'Reports are read by people, not just machines. When a Spark breaks these rules we may hide it, archive it, pause public publishing for your account, or suspend you — proportionately, and with a note explaining why.',
          'When there is a risk of harm, we may act first and explain after. You can always reply by contacting us, and we will re-read a decision if you give us a reason to.',
        ],
      },
      {
        id: 'ownership',
        heading: 'Your words stay yours',
        paragraphs: [
          'You keep ownership of everything you write. You give us a limited licence to store it, deliver it at the moment you chose, and — only if you choose to publish it — show it in Discover.',
          'The service is provided as-is. We work hard to keep delivery reliable, but a letter is not a legal instrument and we cannot promise a delivery down to the second. To the extent the law allows, our liability is limited to what you have paid us — which, for now, is nothing.',
        ],
      },
      {
        id: 'changes',
        heading: 'Changes to these terms',
        paragraphs: [
          'If these terms change in a way that matters, we will tell you before they take effect rather than after. Continuing to use DearSpark means you accept the new version; if you don’t, close your account and we will help you take your letters with you.',
        ],
      },
    ],
  },

  contact: {
    eyebrow: 'Contact',
    title: 'Say hello. We read everything.',
    lede: 'Questions, bugs, or a story about a Spark that arrived on exactly the right morning — all of it welcome.',
    sections: [
      {
        id: 'quick',
        heading: 'Before you write',
        items: [
          { label: 'Password or sign-in trouble', text: 'Reset it in a minute from the forgot-password page — no waiting on us.' },
          { label: 'A Spark you want to report', text: 'Use the report button on the letter itself. Reports are read by a person, usually within a day.' },
          { label: 'Press, partnerships, or something odd', text: 'The email below reaches a human. Odd is fine.' },
        ],
      },
    ],
  },
};

/* ── Contact block: a mailto card plus a message that opens your mail app ── */
function ContactBlock() {
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!message.trim()) {
      toast.info('Add a few words before sending.');
      return;
    }

    const subject = encodeURIComponent(`DearSpark — message from ${name.trim() || 'a reader'}`);
    const body = encodeURIComponent(
      `${message.trim()}\n\n— ${name.trim() || ''}${email.trim() ? `\n${email.trim()}` : ''}`,
    );

    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
    toast.success('Your mail app should open with the message ready to send.');
  };

  return (
    <div className={s.contactGrid}>
      <section className={s.mailCard} aria-labelledby="mail-card-title">
        <span className={s.mailIcon}>
          <Mail size={19} aria-hidden="true" />
        </span>
        <h2 id="mail-card-title" className={s.mailTitle}>
          Write to us directly
        </h2>
        <a className={s.mailLink} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        <p className={s.mailNote}>
          <Clock3 size={14} aria-hidden="true" />
          We usually reply within two working days.
        </p>
        <Link className={s.mailSecondary} to="/how-it-works">
          Or read how a Spark works first
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </section>

      <section className={s.formCard} aria-labelledby="form-card-title">
        <h2 id="form-card-title" className={s.formTitle}>
          Send a message
        </h2>
        <p className={s.formHint}>It opens your own mail app with everything filled in — nothing is stored here.</p>

        <form className={s.form} onSubmit={handleSubmit} noValidate>
          <Field label="Your name" required>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                name="name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="How should we address you?"
              />
            )}
          </Field>

          <Field label="Reply-to email" hint="Only used to answer you back.">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            )}
          </Field>

          <Field label="Message" required hint="A sentence or a paragraph — whichever gets it across.">
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                name="message"
                rows={5}
                maxLength={4000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Tell us what’s on your mind."
              />
            )}
          </Field>

          <div className={s.formActions}>
            <Button type="submit" icon={Mail}>
              Open in my mail app
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

/* ── One editorial section block ─────────────────────────── */
function SectionBlock({ section }) {
  const headingId = `${section.id}-heading`;

  return (
    <section className={s.block} aria-labelledby={headingId}>
      <h2 id={headingId} className={s.blockTitle}>
        {section.heading}
      </h2>

      {section.quote ? <blockquote className={s.pullquote}>{section.quote}</blockquote> : null}

      {section.paragraphs?.map((paragraph, index) => (
        <p key={`p-${index}`} className={s.p}>
          {paragraph}
        </p>
      ))}

      {section.items?.length ? (
        <ul className={s.list}>
          {section.items.map((item, index) =>
            typeof item === 'string' ? (
              <li key={`i-${index}`} className={s.listItem}>
                {item}
              </li>
            ) : (
              <li key={`i-${index}`} className={s.listPair}>
                <strong className={s.listLabel}>{item.label}</strong>
                <span className={s.listText}>{item.text}</span>
              </li>
            ),
          )}
        </ul>
      ) : null}
    </section>
  );
}

/* ── Page ────────────────────────────────────────────────── */
export default function StaticPage({ page }) {
  const content = PAGES[page] || PAGES.about;
  useDocumentTitle(content.title);

  return (
    <PageTransition className={s.page}>
      <article className={s.article}>
        <header className={s.header}>
          <p className="eyebrow">{content.eyebrow}</p>
          <h1 className={s.title}>{content.title}</h1>
          <p className={s.lede}>{content.lede}</p>
        </header>

        <div className={s.body}>
          {content.sections.map((section) => (
            <SectionBlock key={section.id} section={section} />
          ))}

          {page === 'contact' ? <ContactBlock /> : null}

          {page === 'how' ? <FaqSection /> : null}
        </div>

        <nav className={s.pager} aria-label="Other pages">
          <span className={s.pagerLabel}>Keep reading</span>
          {Object.keys(ROUTES)
            .filter((key) => key !== page)
            .map((key) => (
              <Link key={key} className={s.pagerLink} to={ROUTES[key]}>
                {NAV_LABELS[key]}
              </Link>
            ))}
        </nav>
      </article>
    </PageTransition>
  );
}
