import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Sparkles, X, PenLine, Compass, LogIn, Instagram, Youtube, Linkedin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../ui/Button.jsx';
import { CursorGlow, ScrollProgress } from '../motion/Ambient.jsx';

/**
 * Public chrome: sticky nav (that solidifies on scroll), mobile drawer,
 * and the footer. Used by landing, discover, auth and static pages.
 */
export function PublicLayout() {
  const { isAuthenticated, isAdmin } = useAuth();
  const [scrolled, setScrolled] = useState(() => window.scrollY > 12);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close the drawer on navigation.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  return (
    <div className="public-layout">
      <ScrollProgress />
      <CursorGlow />
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className={`site-nav${scrolled ? ' is-scrolled' : ''}`}>
        <div className="site-nav__inner">
          <Link to="/" className="brand" aria-label="DearSpark home">
            <span className="brand__mark" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <span className="brand__word">
              Dear<em>Spark</em>
            </span>
          </Link>

          <nav className="site-nav__links" aria-label="Primary">
            <NavLink to="/discover" className={({ isActive }) => `site-nav__link${isActive ? ' is-active' : ''}`}>
              Discover
            </NavLink>
            <NavLink to="/how-it-works" className={({ isActive }) => `site-nav__link${isActive ? ' is-active' : ''}`}>
              How it works
            </NavLink>
            {isAuthenticated ? (
              <NavLink to="/dashboard" className={({ isActive }) => `site-nav__link${isActive ? ' is-active' : ''}`}>
                My Sparks
              </NavLink>
            ) : null}
            {isAdmin ? (
              <NavLink to="/admin" className={({ isActive }) => `site-nav__link${isActive ? ' is-active' : ''}`}>
                Control Centre
              </NavLink>
            ) : null}
          </nav>

          <div className="site-nav__actions">
            {isAuthenticated ? (
              <Button
                className="desktop-only"
                icon={PenLine}
                onClick={() => navigate('/write')}
                size="sm"
              >
                Write a Spark
              </Button>
            ) : (
              <>
                <Button
                  className="desktop-only"
                  variant="ghost"
                  size="sm"
                  icon={LogIn}
                  onClick={() => navigate('/login')}
                >
                  Login
                </Button>
                <Button className="desktop-only" size="sm" icon={PenLine} onClick={() => navigate('/register')}>
                  Register
                </Button>
              </>
            )}
            <button
              type="button"
              className="nav-toggle"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen ? (
          <motion.nav
            className="mobile-menu"
            aria-label="Mobile"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24 }}
          >
            <NavLink to="/discover">Discover Sparks</NavLink>
            <NavLink to="/how-it-works">How it works</NavLink>
            {isAuthenticated ? (
              <>
                <NavLink to="/dashboard">My Sparks</NavLink>
                <NavLink to="/write">Write a Spark</NavLink>
                <NavLink to="/profile">Profile</NavLink>
                {isAdmin ? <NavLink to="/admin">Control Centre</NavLink> : null}
              </>
            ) : (
              <>
                <NavLink to="/login">Login</NavLink>
                <NavLink to="/register">Create account</NavLink>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                navigate(isAuthenticated ? '/write' : '/register');
              }}
              style={{ color: 'var(--gold)', marginTop: 14, borderBottom: 'none' }}
            >
              {isAuthenticated ? 'Write a Spark →' : 'Start writing →'}
            </button>
          </motion.nav>
        ) : null}
      </AnimatePresence>

      <main id="main">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div>
          <Link to="/" className="brand">
            <span className="brand__mark" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <span className="brand__word">
              Dear<em>Spark</em>
            </span>
          </Link>
          <p className="site-footer__tagline">
            Some words are too important for today. Write it today — choose when it should be heard.
          </p>
          <div className="site-footer__social" aria-label="Social media">
            <a href="https://www.instagram.com/sparkhub.2/?hl=en" target="_blank" rel="noopener noreferrer" aria-label="Instagram">
              <Instagram size={17} aria-hidden="true" />
            </a>
            <a href="https://www.youtube.com/@sparkhub_official5" target="_blank" rel="noopener noreferrer" aria-label="YouTube">
              <Youtube size={17} aria-hidden="true" />
            </a>
            <a href="https://www.linkedin.com/company/sparkhub-5/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">
              <Linkedin size={17} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div>
          <h4>DearSpark</h4>
          <ul>
            <li><Link to="/about">About</Link></li>
            <li><Link to="/how-it-works">How it works</Link></li>
            <li><Link to="/discover">Discover Sparks</Link></li>
            <li><Link to="/contact">Contact</Link></li>
          </ul>
        </div>

        <div>
          <h4>Your account</h4>
          <ul>
            <li><Link to="/login">Login</Link></li>
            <li><Link to="/register">Register</Link></li>
            <li><Link to="/privacy">Privacy</Link></li>
            <li><Link to="/terms">Terms</Link></li>
          </ul>
        </div>
      </div>

      <div className="site-footer__bottom">
        <span>© {new Date().getFullYear()} DearSpark. Words kept safe. All rights reserved to SparkHub.</span>
        <span>
          <Compass size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
          A spark begins with a thought. A letter preserves it. Time gives it meaning.
        </span>
      </div>
    </footer>
  );
}

export default PublicLayout;
