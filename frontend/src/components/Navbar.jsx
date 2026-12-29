import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, Globe, Menu, X } from 'lucide-react';
import { Button } from './Button';
import { useLanguage } from '../i18n/LanguageContext';

function LanguageMenu({ onSelectLanguage }) {
  const { lang, setLang, languages, currentLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('common.switchLanguage')}
        aria-expanded={open}
        title={t('common.switchLanguage')}
        className="flex h-9 items-center gap-1.5 px-3 rounded-lg border border-sand-border bg-warm-white text-umber hover:border-sand-strong hover:text-espresso transition-colors cursor-pointer text-xs font-medium whitespace-nowrap"
      >
        <Globe className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">{currentLanguage.nativeLabel}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('common.language')}
          className="absolute right-0 top-11 z-40 w-52 max-h-80 overflow-y-auto rounded-xl border border-sand-border bg-warm-white p-1 shadow-md"
        >
          {languages.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setLang(item.code);
                  onSelectLanguage?.(item);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-apricot text-espresso font-medium'
                    : 'text-umber hover:bg-parchment hover:text-espresso'
                }`}
              >
                <span className="min-w-0 truncate font-medium text-espresso">
                  {item.nativeLabel}
                </span>
                {active && <Check className="h-3.5 w-3.5 text-sienna shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Navbar({
  variant = 'landing',
  activeSpaceName,
  sectionLabel,
  pageTitle,
  onOpenSidebar,
  onSelectLanguage,
  isAuthenticated = false,
  notifications = [],
}) {
  const { t } = useLanguage();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    if (!notifOpen) return undefined;
    const handleOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [notifOpen]);

  if (variant === 'dashboard') {
    const hasNotifications = notifications.length > 0;
    return (
      <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-10 bg-warm-white/95 backdrop-blur-sm border-b border-sand-border flex items-center justify-between gap-4">
        {/* Left: Mobile Menu & Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label={t('common.openMenu')}
            className="lg:hidden p-2 -ml-2 rounded-lg text-espresso hover:bg-parchment transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
            <span className="hidden md:inline text-taupe truncate max-w-[180px]">
              {activeSpaceName}
            </span>
            <span className="hidden md:inline text-sand-strong" aria-hidden="true">
              /
            </span>
            {sectionLabel && (
              <>
                <span className="hidden sm:inline text-taupe truncate max-w-[140px]">
                  {sectionLabel}
                </span>
                <span className="hidden sm:inline text-sand-strong" aria-hidden="true">
                  /
                </span>
              </>
            )}
            <span className="font-medium text-espresso truncate">{pageTitle}</span>
          </nav>
        </div>

        {/* Right: Language & Real Notifications */}
        <div className="flex items-center gap-2 shrink-0 relative" ref={notifRef}>
          <LanguageMenu onSelectLanguage={onSelectLanguage} />

          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={t('nav.notifications')}
            aria-expanded={notifOpen}
            title={t('nav.notifications')}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-sand-border bg-warm-white text-umber hover:border-sand-strong hover:text-espresso transition-colors cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {hasNotifications && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-sienna" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 z-40 w-80 max-w-[90vw] rounded-xl border border-sand-border bg-warm-white p-4 shadow-md">
              <div className="mb-3 flex items-center justify-between">
                <p className="font-serif text-base font-medium text-espresso">
                  {t('nav.notifications')}
                </p>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label={t('nav.closeNotifications')}
                  className="text-taupe hover:text-espresso cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {hasNotifications ? (
                <ul className="divide-y divide-parchment">
                  {notifications.map((item) => (
                    <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                      <Link
                        to={item.to}
                        onClick={() => setNotifOpen(false)}
                        className="block rounded-lg p-1.5 hover:bg-cream transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-espresso truncate">
                            {item.title}
                          </p>
                          <span className="text-[10px] text-taupe shrink-0">{item.timeAgo}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-umber leading-snug">{item.message}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-xl bg-cream px-4 py-5 text-center">
                  <p className="text-xs font-medium text-espresso">{t('nav.allCaughtUp')}</p>
                  <p className="mt-1 text-[11px] text-taupe">{t('nav.notificationsHint')}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </header>
    );
  }

  /* Clean 3-zone Landing Top Bar */
  return (
    <header className="sticky top-0 z-30 bg-warm-white/95 backdrop-blur-sm border-b border-sand-border">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-6">
        <Link
          to={isAuthenticated ? '/dashboard' : '/'}
          className="font-serif text-xl font-medium tracking-tight text-espresso whitespace-nowrap shrink-0"
        >
          Yaadon Ka Safar
        </Link>
        <nav className="hidden md:flex items-center gap-5 lg:gap-7 text-sm text-umber">
          <a href="#features" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            {t('nav.features')}
          </a>
          <a href="#call-family-more" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            {t('nav.connect')}
          </a>
          <a href="#life-chapters" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            {t('nav.lifeChapters')}
          </a>
          <a href="#future-generations" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            {t('nav.privacy')}
          </a>
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          <LanguageMenu onSelectLanguage={onSelectLanguage} />
          {isAuthenticated ? (
            <Button to="/dashboard" variant="primary" size="sm">
              {t('nav.openSpace')}
            </Button>
          ) : (
            <>
              <Button to="/login" variant="outline" size="sm">
                {t('nav.signIn')}
              </Button>
              <Button to="/signup" variant="primary" size="sm" className="hidden sm:inline-flex">
                {t('nav.createAccount')}
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export default Navbar;
