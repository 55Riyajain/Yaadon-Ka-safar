import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext';

export function Footer({ compact = false, isAuthenticated = false }) {
  const { t } = useLanguage();

  if (compact) {
    return (
      <footer className="border-t border-sand-border/80 px-4 sm:px-6 lg:px-10 py-5 text-xs text-taupe flex flex-wrap items-center justify-between gap-3">
        <span>Yaadon Ka Safar · {t('brand.tagline')}</span>
        <nav aria-label="Workspace footer" className="flex flex-wrap items-center gap-5">
          <Link to="/dashboard" className="hover:text-espresso transition-colors">
            {t('nav.dashboard')}
          </Link>
          <Link to="/library" className="hover:text-espresso transition-colors">
            {t('nav.library')}
          </Link>
          <Link to="/members" className="hover:text-espresso transition-colors">
            {t('nav.members')}
          </Link>
          <Link to="/settings" className="hover:text-espresso transition-colors">
            {t('nav.settings')}
          </Link>
        </nav>
      </footer>
    );
  }

  return (
    <footer className="border-t border-sand-border bg-parchment/60">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <p className="font-serif text-lg text-espresso">Yaadon Ka Safar</p>
          <p className="text-xs text-taupe mt-1">{t('brand.footerSub')}</p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-6 text-sm text-umber">
          <a href="#features" className="hover:text-espresso transition-colors">
            {t('nav.features')}
          </a>
          <a href="#call-family-more" className="hover:text-espresso transition-colors">
            {t('nav.connect')}
          </a>
          <a href="#life-chapters" className="hover:text-espresso transition-colors">
            {t('nav.lifeChapters')}
          </a>
          <a href="#how-it-works" className="hover:text-espresso transition-colors">
            {t('nav.howItWorks')}
          </a>
          {isAuthenticated ? (
            <Link to="/dashboard" className="hover:text-espresso transition-colors">
              {t('nav.openSpace')}
            </Link>
          ) : (
            <>
              <Link to="/login" className="hover:text-espresso transition-colors">
                {t('nav.signIn')}
              </Link>
              <Link to="/signup" className="hover:text-espresso transition-colors">
                {t('nav.createAccount')}
              </Link>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}

export default Footer;
