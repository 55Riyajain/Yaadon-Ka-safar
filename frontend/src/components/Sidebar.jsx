import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  FolderPlus,
  Home,
  LogOut,
  MessageCircleQuestion,
  Mic,
  Settings,
  Users,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Family Dashboard', icon: Home },
  { to: '/library', label: 'Memory Library', icon: BookOpen },
  { to: '/timeline', label: 'Family Timeline', icon: CalendarClock },
  { to: '/ask-history', label: 'Ask Family History', icon: MessageCircleQuestion },
  { to: '/members', label: 'Family Members', icon: Users },
  { to: '/create-space', label: 'Create Family Space', icon: FolderPlus },
  { to: '/settings', label: 'Profile & Settings', icon: Settings },
];

export function Sidebar({
  spaces,
  activeSpace,
  onSelectSpace,
  user,
  onCloseMobile,
  onSignOut,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [spaceOpen, setSpaceOpen] = useState(false);

  const initials = (user?.name || 'YF')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="flex flex-col h-full bg-parchment border-r border-sand-border">
      <div className="px-6 py-5 border-b border-sand-border/80 flex items-center justify-between">
        <Link
          to="/"
          onClick={onCloseMobile}
          className="font-serif text-xl font-medium tracking-tight text-espresso hover:text-chestnut transition-colors whitespace-nowrap shrink-0"
        >
          Yaadon Ka Safar
        </Link>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-umber hover:bg-linen cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Space Switcher */}
      <div className="px-4 pt-4 pb-3 relative">
        <button
          type="button"
          onClick={() => setSpaceOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-warm-white border border-sand-border hover:border-sand-strong transition-colors text-left cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-xs text-taupe">Family Space</p>
            <p className="text-sm font-medium text-espresso truncate">
              {activeSpace?.name || 'No space yet'}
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
              <p className="px-3 py-2 text-xs text-taupe">No family spaces created yet.</p>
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
                    {space.foundedYear ? `Est. ${space.foundedYear}` : 'Family Space'}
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
              New family space
            </Link>
          </div>
        )}
      </div>

      {/* Record CTA */}
      <div className="px-4 pb-4">
        <Link
          to="/record"
          onClick={onCloseMobile}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
            location.pathname === '/record'
              ? 'bg-sienna text-warm-white'
              : 'bg-chestnut text-warm-white hover:bg-chestnut-hover'
          }`}
        >
          <Mic className="w-4 h-4 shrink-0" />
          Record a Memory
        </Link>
      </div>

      {/* Main Nav Links */}
      <nav className="flex-1 overflow-y-auto px-3 space-y-0.5" aria-label="Workspace navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
          const isActive =
            location.pathname === to ||
            (to === '/library' && location.pathname.startsWith('/memories/'));
          return (
            <Link
              key={to}
              to={to}
              onClick={onCloseMobile}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-apricot text-espresso font-medium'
                  : 'text-umber hover:bg-linen/70 hover:text-espresso'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-sienna' : 'text-taupe'}`}
                strokeWidth={isActive ? 2 : 1.75}
              />
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Profile Footer */}
      <div className="p-4 border-t border-sand-border/80">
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
                {user?.name || 'Family Member'}
              </p>
              <p className="text-xs text-taupe truncate">
                {user?.relation || user?.email || 'Account'}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              onSignOut ? onSignOut() : navigate('/');
            }}
            aria-label="Sign out"
            title="Sign out"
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
