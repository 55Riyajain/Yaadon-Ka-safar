import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';

const ROUTE_TITLES = {
  '/dashboard': 'Family Dashboard',
  '/create-space': 'Create Family Space',
  '/record': 'Record a Memory',
  '/library': 'Memory Library',
  '/timeline': 'Family Timeline',
  '/ask-history': 'Ask Your Family History',
  '/members': 'Family Members',
  '/settings': 'Profile & Settings',
};

export function DashboardLayout({
  spaces,
  activeSpace,
  onSelectSpace,
  user,
  onShowToast,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const pageTitle = location.pathname.startsWith('/memories/')
    ? 'Memory Details'
    : ROUTE_TITLES[location.pathname] || 'Family Space';

  const handleSignOut = () => {
    onShowToast?.('Returned to home page');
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
            if (selected) onShowToast?.(`Switched to ${selected.name}`);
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
          activeSpaceName={activeSpace?.name || 'Your Family Space'}
          pageTitle={pageTitle}
          onOpenSidebar={() => setMobileMenuOpen(true)}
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
