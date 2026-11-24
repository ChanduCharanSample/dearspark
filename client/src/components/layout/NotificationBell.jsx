import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, Inbox } from 'lucide-react';
import { useNotifications } from '../../context/NotificationsContext.jsx';
import { formatRelative } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import styles from './NotificationBell.module.css';

/**
 * The bell: unread badge, gentle dropdown panel, mark-all-read.
 * Fetching lives in NotificationsContext (polled, visibility aware).
 */
export function NotificationBell() {
  const { items, unread, open, setOpen, markRead, markAllRead } = useNotifications();
  const ref = useRef(null);
  const [mobilePanel, setMobilePanel] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  return (
    <div className={styles.wrap} ref={ref}>
      <button
        type="button"
        className={cx(styles.bell, unread > 0 && styles.hasUnread)}
        onClick={() => setOpen(!open)}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell size={18} />
        {unread > 0 ? <span className={styles.badge}>{unread > 9 ? '9+' : unread}</span> : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            className={styles.panel}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            role="menu"
            aria-label="Notifications"
          >
            <header className={styles.head}>
              <span>Notifications</span>
              {unread > 0 ? (
                <button type="button" onClick={markAllRead} className={styles.markAll}>
                  <CheckCheck size={14} /> Mark all read
                </button>
              ) : null}
            </header>

            <div className={styles.list}>
              {items.length === 0 ? (
                <div className={styles.empty}>
                  <Inbox size={22} />
                  <p>Nothing yet. Your first notification will arrive soon.</p>
                </div>
              ) : (
                items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className={cx(styles.item, !n.read && styles.unreadItem)}
                    onClick={() => {
                      markRead(n.id);
                      setOpen(false);
                      if (n.link) {
                        // Hand off to the router via a synthetic navigation.
                        window.history.pushState({}, '', n.link);
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }
                    }}
                    role="menuitem"
                  >
                    <span className={styles.itemDot} aria-hidden="true" />
                    <span className={styles.itemBody}>
                      <strong>{n.title}</strong>
                      <span>{n.message}</span>
                      <time dateTime={n.createdAt}>{formatRelative(n.createdAt)}</time>
                    </span>
                  </button>
                ))
              )}
            </div>

            <Link to="/dashboard?tab=notifications" className={styles.footer} onClick={() => setOpen(false)}>
              View all activity →
            </Link>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export default NotificationBell;
