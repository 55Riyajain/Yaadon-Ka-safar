import { Link } from 'react-router-dom';

export function Footer({ compact = false }) {
  if (compact) {
    return (
      <footer className="border-t border-sand-border/80 px-4 sm:px-6 lg:px-10 py-5 text-xs text-taupe flex flex-wrap items-center justify-between gap-3">
        <span>Yaadon Ka Safar · Every voice has a story. Every story deserves to live forever.</span>
        <div className="flex items-center gap-5">
          <Link to="/" className="hover:text-espresso transition-colors">
            Home
          </Link>
          <Link to="/library" className="hover:text-espresso transition-colors">
            Library
          </Link>
          <Link to="/settings" className="hover:text-espresso transition-colors">
            Settings
          </Link>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-sand-border bg-parchment/60">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <p className="font-serif text-lg text-espresso">Yaadon Ka Safar</p>
          <p className="text-xs text-taupe mt-1">
            Every voice has a story. Every story deserves to live forever.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm text-umber">
          <Link to="/dashboard" className="hover:text-espresso transition-colors">
            Dashboard
          </Link>
          <Link to="/library" className="hover:text-espresso transition-colors">
            Memory Library
          </Link>
          <Link to="/timeline" className="hover:text-espresso transition-colors">
            Timeline
          </Link>
          <Link to="/login" className="hover:text-espresso transition-colors">
            Login
          </Link>
          <Link to="/signup" className="hover:text-espresso transition-colors">
            Signup
          </Link>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
