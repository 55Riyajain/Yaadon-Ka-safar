import { Link, useLocation } from 'react-router-dom';
import { Menu, Mic } from 'lucide-react';
import { Button } from './Button';

export function Navbar({ variant = 'landing', activeSpaceName, pageTitle, onOpenSidebar }) {
  const location = useLocation();

  if (variant === 'dashboard') {
    return (
      <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-10 bg-cream/95 backdrop-blur-sm border-b border-sand-border flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 rounded-lg text-espresso hover:bg-parchment transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="hidden sm:inline text-taupe truncate max-w-[200px]">
              {activeSpaceName}
            </span>
            <span className="hidden sm:inline text-sand-strong" aria-hidden="true">
              /
            </span>
            <span className="font-medium text-espresso truncate">{pageTitle}</span>
          </div>
        </div>

        {location.pathname !== '/record' && (
          <Button to="/record" variant="primary" size="md">
            <Mic className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Record a Memory</span>
            <span className="sm:hidden">Record</span>
          </Button>
        )}
      </header>
    );
  }

  /* Clean 3-zone Landing Top Bar */
  return (
    <header className="sticky top-0 z-30 bg-cream/95 backdrop-blur-sm border-b border-sand-border">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <Link
          to="/"
          className="font-serif text-xl font-medium tracking-tight text-espresso whitespace-nowrap shrink-0"
        >
          Yaadon Ka Safar
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-sm text-umber">
          <a href="#how-it-works" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            How It Works
          </a>
          <a href="#featured-memories" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            Sample Archive
          </a>
          <Link to="/timeline" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            Timeline
          </Link>
          <Link to="/ask-history" className="hover:text-espresso transition-colors whitespace-nowrap shrink-0">
            Ask History
          </Link>
        </nav>

        <Button to="/login" variant="secondary" size="sm">
          Sign In
        </Button>
      </div>
    </header>
  );
}

export default Navbar;
