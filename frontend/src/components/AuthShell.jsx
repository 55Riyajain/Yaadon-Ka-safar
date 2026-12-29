import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const WAVE_HEIGHTS = [10, 18, 26, 14, 28, 20, 12, 24, 16, 22, 11, 20];

export const EMAIL_TYPO_MAP = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gnail.com': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'iclod.com': 'icloud.com',
};

export function getSuggestedEmail(email) {
  const clean = (email || '').trim();
  const atIndex = clean.lastIndexOf('@');
  if (atIndex === -1) return null;
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1).toLowerCase();
  if (!local || !domain) return null;
  const fixedDomain = EMAIL_TYPO_MAP[domain];
  if (!fixedDomain) return null;
  return `${local}@${fixedDomain}`;
}

export function SoundwaveSignature({ active = false, intensity = 0.5, label = '' }) {
  const clamped = Math.max(0.2, Math.min(1, intensity));
  return (
    <div className="flex items-center gap-3" aria-hidden={!label}>
      <div className="flex items-center gap-[3px] h-7" aria-hidden="true">
        {WAVE_HEIGHTS.map((base, idx) => {
          const px = Math.round(6 + base * clamped * 0.72);
          return (
            <span
              key={idx}
              className={`w-[2.5px] rounded-full transition-transform transition-colors duration-200 ${
                active ? 'bg-sienna voice-wave-bar' : 'bg-sand-strong'
              }`}
              style={{
                height: `${px}px`,
                animationDelay: `${(idx % 6) * 0.12}s`,
              }}
            />
          );
        })}
      </div>
      {label && <span className="text-xs text-taupe truncate">{label}</span>}
    </div>
  );
}

export function AuthShell({ mode = 'login', leftPanel, children }) {
  const isLogin = mode === 'login';

  return (
    <div className="min-h-screen bg-cream text-espresso flex flex-col">
      {/* Clean 3-zone header contract */}
      <header className="h-16 px-5 sm:px-8 border-b border-sand-border bg-cream/95 backdrop-blur-sm flex items-center justify-between gap-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-umber hover:text-espresso transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Home</span>
        </Link>

        <Link
          to="/"
          className="font-serif text-xl font-medium tracking-tight text-espresso whitespace-nowrap shrink-0"
        >
          Yaadon Ka Safar
        </Link>

        <div className="flex items-center shrink-0">
          <Link
            to={isLogin ? '/signup' : '/login'}
            className="text-sm font-medium text-sienna hover:text-sienna-hover transition-colors whitespace-nowrap shrink-0"
          >
            {isLogin ? 'Create account' : 'Sign in'}
          </Link>
        </div>
      </header>

      {/* Main editorial split */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 py-6 sm:py-10">
        <div className="w-full max-w-[1160px] rounded-3xl bg-warm-white border border-sand-border overflow-hidden shadow-[0_20px_54px_-32px_rgba(43,31,22,0.24)] grid lg:grid-cols-12 items-stretch">
          <aside className="lg:col-span-5 relative hidden lg:flex flex-col min-h-[640px] bg-espresso overflow-hidden">
            {leftPanel}
          </aside>

          <section className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-7">
            {/* Sliding segmented route switch */}
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-sand-border/80">
              <div
                className="relative inline-grid grid-cols-2 p-1 rounded-xl bg-parchment border border-sand-border"
                role="tablist"
                aria-label="Authentication mode"
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-warm-white shadow-xs transition-transform duration-200 ease-out ${
                    isLogin ? 'translate-x-0' : 'translate-x-full'
                  }`}
                />
                <Link
                  to="/login"
                  role="tab"
                  aria-selected={isLogin}
                  className={`relative z-10 px-4 py-1.5 rounded-lg text-xs font-medium text-center transition-colors whitespace-nowrap shrink-0 ${
                    isLogin ? 'text-espresso' : 'text-umber hover:text-espresso'
                  }`}
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  role="tab"
                  aria-selected={!isLogin}
                  className={`relative z-10 px-4 py-1.5 rounded-lg text-xs font-medium text-center transition-colors whitespace-nowrap shrink-0 ${
                    !isLogin ? 'text-espresso' : 'text-umber hover:text-espresso'
                  }`}
                >
                  Create Account
                </Link>
              </div>
              <span className="text-xs text-taupe hidden sm:inline whitespace-nowrap">
                Private family archive
              </span>
            </div>

            <div className="flex-1 flex flex-col justify-center">{children}</div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default AuthShell;
