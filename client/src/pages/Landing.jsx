import { useEffect, useRef } from 'react';
import { lazy, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { gsap } from 'gsap';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Compass,
  Feather,
  Gem,
  Hourglass,
  MailOpen,
  Moon,
  PenLine,
  Quote,
  Sparkles,
  Stamp,
  Target,
} from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { StarField } from '../components/fx/StarField.jsx';
import { Reveal, WordReveal } from '../components/motion/Motion.jsx';
import { TiltCard } from '../components/motion/TiltCard.jsx';
import { Journey } from '../components/motion/Journey.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useDocumentTitle } from '../hooks/index.js';
import { CATEGORY_MAP } from '../utils/constants.js';
import s from './Landing.module.css';

/* The WebGL scene is its own chunk — the page paints before three.js loads. */
const HeroScene = lazy(() => import('../components/three/HeroScene.jsx'));

/* ── The journey ─────────────────────────────────────────── */
const STAGES = [
  {
    key: 'write',
    title: 'Write',
    icon: PenLine,
    copy: 'Open a blank page and let it come out rough. Nothing here has to be polished — it only has to be true.',
  },
  {
    key: 'seal',
    title: 'Seal',
    icon: Stamp,
    copy: 'Choose who it is for, choose the moment it should arrive, then seal it. After that, not even you can change a word.',
  },
  {
    key: 'wait',
    title: 'Wait',
    icon: Clock,
    copy: 'Your Spark waits quietly in the dark — untouched, unopened, carrying your words at exactly the temperature you wrote them.',
  },
  {
    key: 'receive',
    title: 'Receive',
    icon: MailOpen,
    copy: 'When the moment finally comes it lands softly, and reads the way you felt it. Time gave it meaning.',
  },
];

/* ── Why DearSpark ───────────────────────────────────────── */
const REASONS = [
  {
    key: 'future',
    title: 'For the days not yet here',
    icon: Hourglass,
    copy: 'A letter to yourself to be opened on a morning you have not lived yet — graduation, recovery, the first day of something new.',
  },
  {
    key: 'memories',
    title: 'Memories worth keeping',
    icon: Gem,
    copy: 'The details photographs miss: the way someone said your name, the joke that only made sense at midnight.',
  },
  {
    key: 'delayed',
    title: 'Feelings that need time',
    icon: Feather,
    copy: 'Some emotions arrive too loudly to be sent. Seal them, let them cool, and let time decide when they are ready to be read.',
  },
  {
    key: 'anonymous',
    title: 'Words without a name',
    icon: Moon,
    copy: 'Leave a thought in the world without attaching yourself to it. Anonymous Sparks carry only what was written — never who wrote it.',
  },
  {
    key: 'goals',
    title: 'Promises to yourself',
    icon: Target,
    copy: 'Write down who you intend to become, and let a future morning quietly hand it back to you.',
  },
  {
    key: 'moments',
    title: 'Moments that deserve more',
    icon: Sparkles,
    copy: 'Birthdays, graduations, anniversaries, apologies — the days that deserve more than a message sent in a hurry.',
  },
];

/* ── Use cases (hints come from the shared category vocabulary) ── */
const USE_CASE_KEYS = [
  'FUTURE_ME',
  'BIRTHDAY',
  'GRADUATION',
  'ANNIVERSARY',
  'THANK_YOU',
  'APOLOGY',
  'DREAM',
  'ENCOURAGEMENT',
  'SOMEONE_SPECIAL',
  'ANONYMOUS',
];

const USE_CASES = USE_CASE_KEYS.map((key) => ({
  key,
  label: key === 'DREAM' ? 'Dreams' : CATEGORY_MAP[key]?.label || key,
  hint: CATEGORY_MAP[key]?.hint || '',
}));

/* ── Small shared pieces ─────────────────────────────────── */
function SectionHead({ eyebrow, title, lede, id }) {
  return (
    <header className={s.sectionHead}>
      <Reveal>
        <p className="eyebrow">{eyebrow}</p>
      </Reveal>
      <Reveal delay={0.06}>
        <h2 id={id} className={s.sectionTitle}>
          {title}
        </h2>
      </Reveal>
      {lede ? (
        <Reveal delay={0.12}>
          <p className={s.sectionLede}>{lede}</p>
        </Reveal>
      ) : null}
    </header>
  );
}

/* ── Hero ────────────────────────────────────────────────── */
function HeroArtFallback() {
  return (
    <div className={s.artFallback} aria-hidden="true">
      <span className={s.artGlow} />
      <svg className={s.artEnvelope} viewBox="0 0 360 240" focusable="false">
        <defs>
          <linearGradient id="ds-env-body" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#faf5ea" />
            <stop offset="55%" stopColor="#f2ead8" />
            <stop offset="100%" stopColor="#e2d6bc" />
          </linearGradient>
          <linearGradient id="ds-env-flap" x1="0" y1="0" x2="0.7" y2="1">
            <stop offset="0%" stopColor="#f5eede" />
            <stop offset="100%" stopColor="#ded2b6" />
          </linearGradient>
          <radialGradient id="ds-env-seal" cx="34%" cy="30%" r="78%">
            <stop offset="0%" stopColor="#f8ddb0" />
            <stop offset="55%" stopColor="#e8c07a" />
            <stop offset="100%" stopColor="#c79348" />
          </radialGradient>
        </defs>
        <rect x="8" y="14" width="344" height="212" rx="18" fill="url(#ds-env-body)" />
        <rect x="8" y="14" width="344" height="212" rx="18" fill="none" stroke="rgba(232, 192, 122, 0.45)" strokeWidth="1.4" />
        <path d="M9 225 L180 150 L351 225" fill="none" stroke="rgba(43, 38, 32, 0.16)" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M9 25 L180 134 L351 25 Z" fill="url(#ds-env-flap)" stroke="rgba(43, 38, 32, 0.2)" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="180" cy="149" r="25" fill="url(#ds-env-seal)" />
        <circle cx="180" cy="149" r="25" fill="none" stroke="rgba(255, 247, 230, 0.55)" strokeWidth="1.2" />
        <circle cx="180" cy="149" r="17" fill="none" stroke="rgba(120, 84, 32, 0.3)" strokeWidth="1" />
        <path d="M180 138 L183.5 145.5 L191 149 L183.5 152.5 L180 160 L176.5 152.5 L169 149 L176.5 145.5 Z" fill="#fff8ea" opacity="0.92" />
      </svg>
    </div>
  );
}

function Hero() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const writeTarget = isAuthenticated ? '/write' : '/register';

  return (
    <section className={s.hero} aria-labelledby="hero-title">
      <StarField className={s.heroStars} density={0.0002} minStars={70} maxStars={200} />

      <div className={`container ${s.heroInner}`}>
        <div className={s.heroCopy}>
          <Reveal y={14}>
            <p className="eyebrow">A place for words that can’t wait</p>
          </Reveal>

          <h1 id="hero-title" className={s.heroTitle}>
            <WordReveal text="DearSpark" delay={0.15} stagger={0.07} />
          </h1>

          <Reveal delay={0.42} y={18}>
            <h2 className={s.heroTagline}>Some words are too important for today.</h2>
          </Reveal>

          <Reveal delay={0.54} y={18}>
            <p className={s.heroSupport}>
              Some feelings deserve more than a moment. Write them today, seal them safely, and let
              time decide when they’re heard.
            </p>
          </Reveal>

          <Reveal delay={0.66} y={20}>
            <div className={s.heroActions}>
              <Button size="lg" icon={PenLine} onClick={() => navigate(writeTarget)}>
                Write a Spark
              </Button>
              <Button size="lg" variant="outline" icon={Compass} onClick={() => navigate('/discover')}>
                Discover Sparks
              </Button>
            </div>
          </Reveal>

          <Reveal delay={0.78} y={16}>
            <p className={s.heroFootnote}>
              Write it today. Choose when it should be heard.
            </p>
          </Reveal>
        </div>

        <div className={s.heroArt}>
          <Suspense fallback={<HeroArtFallback />}>
            <HeroScene />
          </Suspense>
        </div>
      </div>

      <a className={s.scrollCue} href="#how-it-works">
        <span className={s.scrollCueLabel}>How it works</span>
        <ChevronDown size={16} aria-hidden="true" />
      </a>
    </section>
  );
}

/* ── How it works ────────────────────────────────────────── */
function HowItWorks() {
  const sectionRef = useRef(null);
  const observerRef = useRef(null);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return undefined;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const ctx = gsap.context(() => {
      const line = root.querySelector('[data-timeline-line]');
      const rings = Array.from(root.querySelectorAll('[data-timeline-ring]'));
      if (!line) return;

      gsap.set(line, { scaleX: 0, transformOrigin: 'left center' });
      if (rings.length) gsap.set(rings, { scale: 0.45, opacity: 0 });

      const io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
          tl.to(line, { scaleX: 1, duration: 1.15, ease: 'power2.inOut' });
          if (rings.length) tl.to(rings, { scale: 1, opacity: 1, duration: 0.5, stagger: 0.14 }, 0.24);
          io.disconnect();
        },
        { threshold: 0.25 },
      );

      io.observe(root);
      observerRef.current = io;
    }, root);

    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      ctx.revert();
    };
  }, []);

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      className={s.section}
      aria-labelledby="how-title"
    >
      <div className="container">
        <SectionHead
          id="how-title"
          eyebrow="How it works"
          title="Four quiet steps between a thought and a moment."
          lede="Nothing is rushed. You write once, seal once, and DearSpark keeps the rest."
        />

        <div className={s.timeline}>
          <span className={s.timelineLine} data-timeline-line aria-hidden="true" />

          <ol className={s.timelineTrack}>
            {STAGES.map((stage, i) => {
              const Icon = stage.icon;
              return (
                <li key={stage.key}>
                  <Reveal className={s.stage} delay={i * 0.12}>
                    <span className={s.stageHead}>
                      <span className={s.stageRing} data-timeline-ring aria-hidden="true" />
                      <span className={s.stageIcon}>
                        <Icon size={24} aria-hidden="true" />
                      </span>
                      <span className={s.stageNum} aria-hidden="true">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </span>
                    <h3 className={s.stageTitle}>{stage.title}</h3>
                    <p className={s.stageCopy}>{stage.copy}</p>
                  </Reveal>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ── Why DearSpark ───────────────────────────────────────── */
function WhyDearSpark() {
  return (
    <section className={s.section} aria-labelledby="why-title">
      <div className="container">
        <SectionHead
          id="why-title"
          eyebrow="Why DearSpark?"
          title="Some feelings don’t belong to today."
          lede="A message sent in the moment says what you felt. A message sent in time says what you meant."
        />

        <div className={s.reasonsGrid}>
          {REASONS.map((reason, i) => {
            const Icon = reason.icon;
            return (
              <Reveal key={reason.key} className={s.reasonWrap} delay={i * 0.07}>
                <TiltCard className={s.reason}>
                  <span className={s.reasonIcon}>
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <h3 className={s.reasonTitle}>{reason.title}</h3>
                  <p className={s.reasonCopy}>{reason.copy}</p>
                </TiltCard>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ── Use cases ───────────────────────────────────────────── */
function UseCases() {
  return (
    <section className={s.section} aria-labelledby="use-title">
      <div className="container">
        <SectionHead
          id="use-title"
          eyebrow="Where a Spark fits"
          title="Ten reasons to write one tonight."
          lede="Pick the moment. The words will find their way."
        />

        <div className={s.useGrid}>
          {USE_CASES.map((item, i) => (
            <Reveal key={item.key} className={s.useWrap} delay={Math.min(i, 6) * 0.05}>
              <Link to="/register" className={s.useCard}>
                <span className={s.useLabel}>{item.label}</span>
                <span className={s.useHint}>{item.hint}</span>
                <ArrowRight className={s.useArrow} size={15} aria-hidden="true" />
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Anonymous world ─────────────────────────────────────── */
function AnonymousWorld() {
  const navigate = useNavigate();

  return (
    <section className={s.anonSection} aria-labelledby="anon-title">
      <StarField className={s.anonStars} density={0.00018} minStars={40} maxStars={120} opacity={0.9} />

      <div className={`container ${s.anonInner}`}>
        <div className={s.anonCopy}>
          <Reveal>
            <p className="eyebrow">Sparks from somewhere</p>
          </Reveal>
          <Reveal delay={0.06}>
            <h2 id="anon-title" className={s.anonTitle}>
              Some words were never meant to carry a name.
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className={s.anonText}>
              Anonymous Sparks hold only what was written — no profile, no signature, no trail back to
              the person behind them. Just a thought, waiting for whoever needed it that day.
            </p>
          </Reveal>
          <Reveal delay={0.18}>
            <div className={s.anonActions}>
              <Button icon={Compass} onClick={() => navigate('/discover')}>
                Read Sparks From Somewhere
              </Button>
              <Link to="/how-it-works" className={s.anonLink}>
                How anonymity works
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>

        <Reveal className={s.anonArt} delay={0.14} y={30}>
          <figure className={s.quoteCard}>
            <Quote size={20} aria-hidden="true" />
            <blockquote className={s.quoteText}>
              <p>Someone out there needed to hear this.</p>
            </blockquote>
            <figcaption className={s.quoteMeta}>
              An anonymous Spark, delivered at 06:12 on a Tuesday
            </figcaption>
          </figure>
          <span className={s.quoteShadow} aria-hidden="true" />
        </Reveal>
      </div>
    </section>
  );
}

/* ── Closing invitation ──────────────────────────────────── */
function FinalCta() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  return (
    <section className={s.finalCta} aria-labelledby="final-title">
      <div className="container-narrow">
        <Reveal>
          <p className="eyebrow">When you’re ready</p>
          <h2 id="final-title" className={s.finalTitle}>
            Maybe there’s something you’ve been meaning to say.
          </h2>
          <p className={s.finalCopy}>
            A sentence you keep saving for the right time. DearSpark will keep it safe until the time
            arrives — and not a day before.
          </p>
          <Button size="lg" icon={PenLine} pulse onClick={() => navigate(isAuthenticated ? '/write' : '/register')}>
            Write Your Spark
          </Button>
        </Reveal>
      </div>
    </section>
  );
}

/* ── Page ────────────────────────────────────────────────── */
export default function Landing() {
  useDocumentTitle('');

  return (
    <div className={s.page}>
      <Hero />
      <HowItWorks />
      <Journey />
      <WhyDearSpark />
      <UseCases />
      <AnonymousWorld />
      <FinalCta />
    </div>
  );
}
