import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { useLanguage } from '../i18n/LanguageContext';

const ROUTE_META = {
  '/dashboard': { sectionKey: 'nav.sectionOverview', titleKey: 'nav.dashboard' },
  '/create-space': { sectionKey: 'nav.familySpace', titleKey: 'nav.createSpace' },
  '/record': { sectionKey: 'nav.sectionMemories', titleKey: 'nav.recordMemory' },
  '/library': { sectionKey: 'nav.sectionMemories', titleKey: 'nav.library' },
  '/gallery': { sectionKey: 'nav.sectionMemories', titleKey: 'nav.gallery' },
  '/memory-book': { sectionKey: 'nav.sectionMemories', titleKey: 'nav.memoryBook' },
  '/members': { sectionKey: 'nav.sectionFamily', titleKey: 'nav.members' },
  '/timeline': { sectionKey: 'nav.sectionFamily', titleKey: 'nav.timeline' },
  '/connect': { sectionKey: 'nav.sectionFamily', titleKey: 'nav.connect' },
  '/ask-history': { sectionKey: 'nav.sectionAssistant', titleKey: 'nav.askHistory' },
  '/settings': { sectionKey: 'nav.sectionAssistant', titleKey: 'nav.settings' },
};

function buildLiveNotifications(reminders = [], members = []) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const items = [];

  for (const r of reminders) {
    if (r.isCompleted || !r.reminderDate) continue;
    const parts = String(r.reminderDate).split('-').map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(Number.isNaN)) continue;
    let target = new Date(
      r.recurringYearly ? today.getFullYear() : parts[0],
      parts[1] - 1,
      parts[2]
    );
    if (r.recurringYearly && target < today) {
      target = new Date(today.getFullYear() + 1, parts[1] - 1, parts[2]);
    }
    const daysAway = Math.round((target - today) / (1000 * 60 * 60 * 24));
    if (daysAway >= 0 && daysAway <= 30) {
      items.push({
        id: `rem-${r.id}`,
        title: r.title,
        message: r.notes || 'Upcoming family reminder',
        timeAgo: daysAway === 0 ? 'Today' : daysAway === 1 ? 'Tomorrow' : `In ${daysAway}d`,
        to: '/connect',
        daysAway,
      });
    }
  }

  for (const m of members) {
    if (!m.birthDate) continue;
    const parts = String(m.birthDate).split('-').map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(Number.isNaN)) continue;
    let target = new Date(today.getFullYear(), parts[1] - 1, parts[2]);
    if (target < today) target = new Date(today.getFullYear() + 1, parts[1] - 1, parts[2]);
    const daysAway = Math.round((target - today) / (1000 * 60 * 60 * 24));
    if (daysAway >= 0 && daysAway <= 30) {
      items.push({
        id: `bday-${m.id}`,
        title: `${m.name}'s Birthday`,
        message: m.relation ? `${m.relation} — consider reaching out.` : 'Upcoming family birthday.',
        timeAgo: daysAway === 0 ? 'Today' : daysAway === 1 ? 'Tomorrow' : `In ${daysAway}d`,
        to: '/members',
        daysAway,
      });
    }
  }

  return items.sort((a, b) => a.daysAway - b.daysAway).slice(0, 6);
}

export function DashboardLayout({
  spaces = [],
  activeSpace,
  onSelectSpace,
  user,
  onUpdateUser,
  reminders = [],
  members = [],
  onShowToast,
  onSignOut,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const isMemoryDetail = location.pathname.startsWith('/memories/');
  const routeInfo = ROUTE_META[location.pathname];
  const sectionLabel = isMemoryDetail
    ? t('nav.sectionMemories')
    : routeInfo?.sectionKey
      ? t(routeInfo.sectionKey)
      : '';
  const pageTitle = isMemoryDetail
    ? t('nav.memoryDetails')
    : t(routeInfo?.titleKey || 'nav.familySpace');

  const notifications = useMemo(
    () => buildLiveNotifications(reminders, members),
    [reminders, members]
  );

  const handleSignOut = () => {
    onSignOut?.();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-cream text-espresso">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
        <Sidebar
          spaces={spaces}
          activeSpace={activeSpace}
          onSelectSpace={(id) => {
            onSelectSpace(id);
            const selected = spaces.find((s) => s.id === id);
            if (selected) onShowToast?.(t('nav.switchedSpace', { name: selected.name }));
          }}
          user={user}
          onSignOut={handleSignOut}
        />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-espresso/35 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[276px] max-w-[85vw] h-full shadow-xl z-10">
            <Sidebar
              spaces={spaces}
              activeSpace={activeSpace}
              onSelectSpace={(id) => {
                onSelectSpace(id);
                setMobileMenuOpen(false);
              }}
              user={user}
              onCloseMobile={() => setMobileMenuOpen(false)}
              onSignOut={handleSignOut}
            />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <Navbar
          variant="dashboard"
          activeSpaceName={activeSpace?.name || t('nav.familySpace')}
          sectionLabel={sectionLabel}
          pageTitle={pageTitle}
          onOpenSidebar={() => setMobileMenuOpen(true)}
          onSelectLanguage={(selectedLang) => {
            if (onUpdateUser && user) {
              onUpdateUser({ ...user, language: selectedLang.profileValue });
            }
            onShowToast?.(t('settings.languageSavedToast', { lang: selectedLang.nativeLabel }));
          }}
          notifications={notifications}
        />

        <main className="flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 lg:py-10">
          <Outlet />
        </main>

        <Footer compact />
      </div>
    </div>
  );
}

export default DashboardLayout;
