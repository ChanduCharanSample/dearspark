import { useState } from 'react';
import { Reveal, Stagger } from '../motion/Motion.jsx';
import styles from './FaqSection.module.css';

/**
 * Premium FAQ accordion (reusable). NOT tied to the landing page.
 * `id="faq"`, scroll-triggered staggered reveal, accessible accordion.
 */
const FAQ_ITEMS = [
  { q: 'What is DearSpark?', a: 'DearSpark is a little corner where you can write meaningful letters, seal your thoughts, and schedule them to arrive at a moment that matters.' },
  { q: 'How does DearSpark work?', a: 'Choose a letter category, write your message, preview it, seal your Spark, and choose when you want it to be available.' },
  { q: 'Does the recipient need a DearSpark account?', a: 'No. You can share your private letter link with someone, and they can open it without creating an account.' },
  { q: 'How can I share my letter?', a: 'Once your Spark is created, you can copy its private link and share it through WhatsApp, Instagram, or any other platform.' },
  { q: 'Can I write a letter to my future self?', a: "Absolutely! Write a message for your future self and schedule it for a date you'd love to revisit your thoughts." },
  { q: 'What types of letters can I create?', a: 'You can create letters for yourself, someone special, friends, family, birthdays, graduations, and anniversaries.' },
  { q: 'Can I choose when my letter arrives?', a: 'Yes. Choose a suitable future date using the scheduling options available while creating your Spark.' },
  { q: 'Are my letters private?', a: "DearSpark is designed to keep your letters private. Access to shared letters is controlled through their private links and the application's access permissions." },
  { q: 'Can I create more than one letter?', a: 'Yes! You can create multiple Sparks for different people, occasions, and moments.' },
  { q: 'Is DearSpark free to use?', a: 'Yes — DearSpark is currently free to use. There are no paid plans required to create, seal, schedule, or open a Spark.' },
];

export function FaqSection() {
  const [open, setOpen] = useState(-1);

  return (
    <section id="faq" className={styles.faqSection} aria-labelledby="faq-title">
      <div className={styles.faqParticles} aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className={styles.faqParticle} style={{ '--i': i }} />
        ))}
      </div>

      <div className="container">
        <Reveal>
          <p className="eyebrow">Frequently asked</p>
          <h2 id="faq-title" className={styles.faqTitle}>Curious about something?</h2>
          <p className={styles.faqSubtitle}>Everything you need to know before sending a little Spark.</p>
        </Reveal>

        <Stagger className={styles.faqList} gap={0.06}>
          {FAQ_ITEMS.map((item, i) => {
            const isOpen = open === i;
            const qid = `faq-q-${i}`;
            const aid = `faq-a-${i}`;
            return (
              <div key={item.q} className={`${styles.faqItem}${isOpen ? ` ${styles.faqItemOpen}` : ''}`}>
                <h3 className={styles.faqQuestion}>
                  <button
                    type="button"
                    id={qid}
                    className={styles.faqButton}
                    aria-expanded={isOpen}
                    aria-controls={aid}
                    onClick={() => setOpen((cur) => (cur === i ? -1 : i))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((cur) => (cur === i ? -1 : i)); }
                    }}
                  >
                    <span>{item.q}</span>
                    <span className={styles.faqIcon} aria-hidden="true" />
                  </button>
                </h3>
                <div id={aid} role="region" aria-labelledby={qid} className={styles.faqAnswer} data-open={isOpen ? 'true' : 'false'}>
                  <div className={styles.faqAnswerInner}><p>{item.a}</p></div>
                </div>
              </div>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}

export default FaqSection;
