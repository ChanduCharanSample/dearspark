import { useRef, useState } from 'react';
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import { Feather, MailOpen, PenLine, Stamp, Timer } from 'lucide-react';
import { Reveal } from './Motion.jsx';
import s from './Journey.module.css';

/* ─────────────────────────────────────────────────────────────
   The journey — a scroll-driven letter, told in five movements.

   One sticky CSS-3D envelope, not a second WebGL canvas. The page
   keeps its natural scroll; nothing is pinned or hijacked.
   ───────────────────────────────────────────────────────────── */

const STEPS = [
  {
    key: 'thought',
    icon: Feather,
    title: 'The thought',
    copy: 'It starts as a sentence you keep almost saying. Too tender for a text, too heavy to carry alone.',
    caption: 'A thought, barely spoken',
  },
  {
    key: 'letter',
    icon: PenLine,
    title: 'The letter',
    copy: 'You write it down slowly. No performance, no audience — just the truest version of what you mean.',
    caption: 'Words become a letter',
  },
  {
    key: 'seal',
    icon: Stamp,
    title: 'The seal',
    copy: 'You choose the person and the moment. Then you seal it, and the words belong to time.',
    caption: 'Sealed, and held',
  },
  {
    key: 'wait',
    icon: Timer,
    title: 'The wait',
    copy: 'It travels quietly through days you have not lived yet. Untouched, unopened, exactly as you wrote it.',
    caption: 'Carried through time',
  },
  {
    key: 'moment',
    icon: MailOpen,
    title: 'The moment',
    copy: 'One ordinary morning, it arrives. And the words land the way you felt them — not a day early.',
    caption: 'Opened at last',
  },
];

function LetterPaper({ style }) {
  return (
    <motion.div className={s.paper} style={style} aria-hidden="true">
      <span className={s.paperLine} />
      <span className={s.paperLine} />
      <span className={`${s.paperLine} ${s.paperLineShort}`} />
      <span className={s.paperLine} />
      <span className={`${s.paperLine} ${s.paperLineMid}`} />
      <span className={s.paperSign} />
    </motion.div>
  );
}

export function Journey() {
  const sectionRef = useRef(null);
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.82', 'end 0.35'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    const next = value < 0.18 ? 0 : value < 0.4 ? 1 : value < 0.58 ? 2 : value < 0.76 ? 3 : 4;
    setIndex((current) => (current === next ? current : next));
  });

  const paperY = useTransform(scrollYProgress, [0, 0.16, 0.3, 0.34], ['-42%', '-42%', '0%', '0%']);
  const paperScale = useTransform(scrollYProgress, [0.27, 0.34], [1, 0.03]);
  const paperOpacity = useTransform(scrollYProgress, [0.31, 0.37], [1, 0]);
  const flapOpacity = useTransform(scrollYProgress, [0.27, 0.34], [0, 1]);
  const flapRotate = useTransform(scrollYProgress, [0.3, 0.48], [-166, 0]);
  const sealScale = useTransform(scrollYProgress, [0.46, 0.56, 0.66], [0.2, 1.08, 1]);
  const sealOpacity = useTransform(scrollYProgress, [0.45, 0.52], [0, 1]);
  const envY = useTransform(scrollYProgress, [0.66, 0.98], [0, -96]);
  const envScale = useTransform(scrollYProgress, [0.66, 0.98], [1, 0.84]);
  const envRotate = useTransform(scrollYProgress, [0.66, 0.98], [0, 5]);
  const trailOpacity = useTransform(scrollYProgress, [0.68, 0.8, 0.95], [0, 0.9, 0.35]);
  const auraOpacity = useTransform(scrollYProgress, [0.4, 0.6, 0.8], [0.2, 0.8, 0.5]);

  return (
    <section ref={sectionRef} className={s.section} aria-labelledby="journey-title">
      <div className="container">
        <header className={s.head}>
          <Reveal>
            <p className="eyebrow">The journey of a Spark</p>
          </Reveal>
          <Reveal delay={0.06}>
            <h2 id="journey-title" className={s.title}>
              From a thought to a moment — in five quiet movements.
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className={s.lede}>
              Scroll slowly. Nothing here is in a hurry, and neither are the words you leave behind.
            </p>
          </Reveal>
        </header>

        <div className={s.grid}>
          <ol className={s.steps}>
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <li key={step.key} className={s.stepItem}>
                  <Reveal className={s.step} delay={0.04}>
                    <span className={s.stepNum} aria-hidden="true">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className={s.stepIcon} aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <h3 className={s.stepTitle}>{step.title}</h3>
                    <p className={s.stepCopy}>{step.copy}</p>
                  </Reveal>
                </li>
              );
            })}
          </ol>

          <div className={s.stageCol}>
            <div className={s.stageSticky}>
              <div className={s.stage}>
                <motion.span
                  className={s.aura}
                  style={reduced ? undefined : { opacity: auraOpacity }}
                  aria-hidden="true"
                />

                <div className={s.stars} aria-hidden="true">
                  <span /><span /><span /><span /><span /><span />
                </div>

                <motion.div
                  className={s.envScene}
                  style={reduced ? undefined : { y: envY, scale: envScale, rotate: envRotate }}
                >
                  <div className={s.envelope} aria-hidden="true">
                    <div className={s.envBack} />

                    <LetterPaper
                      style={reduced ? undefined : { y: paperY, scaleY: paperScale, opacity: paperOpacity }}
                    />

                    <div className={s.envPocket}>
                      <span className={s.pocketLeft} />
                      <span className={s.pocketRight} />
                      <span className={s.pocketBottom} />
                    </div>

                    <motion.div
                      className={s.envFlap}
                      style={reduced ? { rotateX: 0 } : { rotateX: flapRotate, opacity: flapOpacity }}
                    />

                    <motion.div
                      className={s.envSeal}
                      style={reduced ? undefined : { scale: sealScale, opacity: sealOpacity }}
                    >
                      <span className={s.sealStar} aria-hidden="true">✦</span>
                    </motion.div>
                  </div>
                </motion.div>

                <motion.div
                  className={s.trail}
                  style={reduced ? undefined : { opacity: trailOpacity }}
                  aria-hidden="true"
                >
                  <span /><span /><span /><span /><span />
                </motion.div>

                <div className={s.stageCaption}>
                  <span className={s.captionIndex} aria-hidden="true">
                    {String(index + 1).padStart(2, '0')} / 05
                  </span>
                  <p className={s.captionText}>{STEPS[index].caption}</p>
                  <span className={s.captionHint}>
                    {index === 4 ? 'Your words are safe now.' : 'Keep scrolling'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Journey;
