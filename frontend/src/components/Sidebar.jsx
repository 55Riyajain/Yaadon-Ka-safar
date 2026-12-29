import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookHeart,
  BookOpen,
  CalendarClock,
  ChevronDown,
  FolderPlus,
  GitBranch,
  Home,
  Images,
  LogOut,
  MessageCircleQuestion,
  Mic,
  PhoneCall,
  Settings,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

const NAV_SECTIONS = [
  {
    titleKey: 'nav.sectionOverview',
    items: [
      { to: '/dashboard', labelKey: 'nav.dashboard', icon: Home },
    ],
  },
  {
    titleKey: 'nav.sectionMemories',
    items: [
      { to: '/record', labelKey: 'nav.recordMemory', icon: Mic },
      { to: '/library', labelKey: 'nav.library', icon: BookOpen, matchPrefix: '/memories/' },
      { to: '/gallery', labelKey: 'nav.gallery', icon: Images },
      { to: '/memory-book', labelKey: 'nav.memoryBook', icon: BookHeart },
    ],
  },
  {
    titleKey: 'nav.sectionFamily',
    items: [
      { to: '/members', labelKey: 'nav.members', icon: GitBranch },
      { to: '/timeline', labelKey: 'nav.timeline', icon: CalendarClock },
      { to: '/connect', labelKey: 'nav.connect', icon: PhoneCall },
    ],
  },
  {
    titleKey: 'nav.sectionAssistant',
    items: [
      { to: '/ask-history', labelKey: 'nav.askHistory', icon: MessageCircleQuestion },
      { to: '/settings', labelKey: 'nav.settings', icon: Settings },
    ],
  },
];

export function Sidebar({
  spaces = [],
  activeSpace,
  onSelectSpace,
  user,
  onCloseMobile,
  onSignOut,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [spaceOpen, setSpaceOpen] = useState(false);

  const initials = (user?.name || 'YF')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="flex flex-col h-full bg-warm-white border-r border-sand-border">
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-sand-border flex items-center justify-between shrink-0">
        <Link
          to="/dashboard"
          onClick={onCloseMobile}
          className="font-serif text-xl font-medium tracking-tight text-espresso hover:text-sienna transition-colors whitespace-nowrap shrink-0"
        >
          Yaadon Ka Safar
        </Link>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t('common.closeMenu')}
            className="lg:hidden p-1.5 rounded-lg text-umber hover:bg-linen cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Space Switcher */}
      <div className="px-4 pt-4 pb-3 relative shrink-0">
        <button
          type="button"
          onClick={() => setSpaceOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-cream border border-sand-border hover:border-sand-strong transition-colors text-left cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-taupe">
              {t('nav.familySpace')}
            </p>
            <p className="text-sm font-medium text-espresso truncate">
              {activeSpace?.name || t('nav.noSpaceYet')}
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-taupe shrink-0 transition-transform ${
              spaceOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {spaceOpen && (
          <div className="absolute left-4 right-4 top-full mt-1 z-30 rounded-xl bg-warm-white border border-sand-border shadow-lg py-1.5">
            {spaces.length === 0 ? (
              <p className="px-3 py-2 text-xs text-taupe">{t('nav.noSpacesCreated')}</p>
            ) : (
              spaces.map((space) => (
                <button
                  key={space.id}
                  type="button"
                  onClick={() => {
                    onSelectSpace(space.id);
                    setSpaceOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-parchment transition-colors cursor-pointer ${
                    space.id === activeSpace?.id ? 'text-sienna font-medium' : 'text-espresso'
                  }`}
                >
                  <span className="block truncate">{space.name}</span>
                  <span className="block text-xs text-taupe truncate tabular-nums">
                    {space.foundedYear ? `Est. ${space.foundedYear}` : t('nav.familySpace')}
                    {space.roots ? ` · ${space.roots}` : ''}
                  </span>
                </button>
              ))
            )}
            <div className="my-1 border-t border-sand-border/80" />
            <Link
              to="/create-space"
              onClick={() => {
                setSpaceOpen(false);
                onCloseMobile?.();
              }}
              className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-chestnut hover:bg-parchment transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              {t('nav.newFamilySpace')}
            </Link>
          </div>
        )}
      </div>

      {/* Grouped Navigation Sections */}
      <nav
        className="flex-1 overflow-y-auto px-3 pb-4 space-y-5"
        aria-label="Workspace navigation"
      >
        {NAV_SECTIONS.map((section) => (
          <div key={section.titleKey} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-medium text-taupe">
              {t(section.titleKey)}
            </p>
            {section.items.map(({ to, labelKey, icon: Icon, matchPrefix }) => {
              const isActive =
                location.pathname === to ||
                Boolean(matchPrefix && location.pathname.startsWith(matchPrefix));
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={onCloseMobile}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-apricot text-sienna font-medium'
                      : 'text-umber hover:bg-cream hover:text-espresso'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-sienna' : 'text-taupe'}`}
                    strokeWidth={isActive ? 2 : 1.75}
                  />
                  <span className="truncate">{t(labelKey)}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Profile Footer */}
      <div className="p-4 border-t border-sand-border/80 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/settings"
            onClick={onCloseMobile}
            className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
          >
            <div className="h-9 w-9 rounded-full bg-apricot-deep text-chestnut font-serif text-sm font-medium flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-espresso truncate">
                {user?.name || t('nav.familyMember')}
              </p>
              <p className="text-xs text-taupe truncate">
                {user?.relation || user?.email || t('nav.account')}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              onSignOut ? onSignOut() : navigate('/');
            }}
            aria-label={t('nav.signOut')}
            title={t('nav.signOut')}
            className="p-2 rounded-lg text-taupe hover:text-espresso hover:bg-linen transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default Sidebar;
