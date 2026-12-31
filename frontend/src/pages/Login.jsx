import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Pause,
  Play,
} from 'lucide-react';
import { AuthShell, getSuggestedEmail, SoundwaveSignature } from '../components/AuthShell';
import { Button } from '../components/Button';
import { FAMILY_IMAGES, TEST_ACCOUNT } from '../data/familyMembers';
import { formatNameFromEmail } from '../utils/formatNameFromEmail';

const REMEMBER_EMAIL_KEY = 'yaadon_remembered_email_v2';
const LEGACY_REMEMBER_EMAIL_KEY = 'yaadon_remembered_email';
const CHAPTER_DURATION_MS = 6000;

const CHAPTERS = [
  {
    index: '01',
    label: 'Letters',
    image: FAMILY_IMAGES.weddingAlbum,
    alt: 'Open heirloom family photo album and ribbon-tied letters on warm linen',
    quote: '“Every handwritten note and quiet photograph holds a voice waiting to be heard again.”',
    meta: 'Written keepsakes · Audio transcripts',
  },
  {
    index: '02',
    label: 'Gatherings',
    image: FAMILY_IMAGES.heroVeranda,
    alt: 'Multi-generational Indian family looking through a vintage photo album on a veranda',
    quote: '“Bring generations together around the stories that shaped your family.”',
    meta: 'Private family spaces · Shared timeline',
  },
  {
    index: '03',
    label: 'Kitchens',
    image: FAMILY_IMAGES.grandmotherKitchen,
    alt: 'Grandmother and granddaughter rolling warm flatbread in a sunlit heritage kitchen',
    quote: '“Preserve recipes, laughter, and afternoon memories in the voices you love most.”',
    meta: 'Hindi, English & regional languages',
  },
  {
    index: '04',
    label: 'Monsoons',
    image: FAMILY_IMAGES.monsoonChai,
    alt: 'Warm cups of chai shared on a veranda overlooking monsoon rain',
    quote: '“Rainy afternoons turn fleeting conversations into stories your children will keep.”',
    meta: 'Voice recordings · Timeless stories',
  },
];

const SIGN_IN_METHODS = [
  { id: 'password', label: 'Password', icon: KeyRound },
  { id: 'otp', label: '6-Digit Code', icon: Mail },
  { id: 'link', label: 'Email Link', icon: Link2 },
];

function deriveGreetingName(email, accounts, members) {
  const clean = email.trim().toLowerCase();
  if (!clean) return '';
  const accountMatch = accounts.find((a) => (a.email || '').toLowerCase() === clean);
  if (accountMatch?.name) return accountMatch.name.trim().split(/\s+/)[0];
  const memberMatch = members.find((m) => (m.email || '').toLowerCase() === clean);
  if (memberMatch?.name) return memberMatch.name.trim().split(/\s+/)[0];
  return formatNameFromEmail(clean);
}

function getInitials(name, fallback = 'YM') {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback;
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export function Login({ accounts = [], members = [], onLogin }) {
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from;
  const redirectTo =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : '/dashboard';

  const [chapterIdx, setChapterIdx] = useState(0);
  const [reelPaused, setReelPaused] = useState(false);
  const [imageFailed, setImageFailed] = useState({});

  // 'signin' | 'forgot' | 'forgot-sent' | 'link-sent'
  const [view, setView] = useState('signin');
  // 'password' | 'otp' | 'link'
  const [method, setMethod] = useState('password');

  const [email, setEmail] = useState(() => {
    try {
      window.localStorage.removeItem(LEGACY_REMEMBER_EMAIL_KEY);
      return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [emailTouched, setEmailTouched] = useState(false);

  // 6-digit paste-friendly OTP
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const otpRefs = [
    useRef(null),
    useRef(null),
    useRef(null),
    useRef(null),
    useRef(null),
    useRef(null),
  ];
  const passwordInputRef = useRef(null);

  // Live typing wave & validation shake
  const [isTyping, setIsTyping] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const typingTimerRef = useRef(null);
  const redirectTimerRef = useRef(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successName, setSuccessName] = useState('');

  useEffect(() => {
    if (reelPaused) return undefined;
    const timer = window.setInterval(() => {
      setChapterIdx((prev) => (prev + 1) % CHAPTERS.length);
    }, CHAPTER_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [reelPaused, chapterIdx]);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (redirectTimerRef.current) window.clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const triggerShake = (message) => {
    setError(message);
    setShakeKey((k) => k + 1);
  };

  const pulseTyping = () => {
    setIsTyping(true);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setIsTyping(false), 750);
  };

  const normalizedEmail = email.trim().toLowerCase();
  const matchedProfile =
    accounts.find((a) => (a.email || '').toLowerCase() === normalizedEmail) ||
    members.find((m) => (m.email || '').toLowerCase() === normalizedEmail) ||
    null;
  const greetingName = deriveGreetingName(email, accounts, members);
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const suggestedEmail = !isEmailValid || email.trim() ? getSuggestedEmail(email) : null;
  const showSuggestion = Boolean(suggestedEmail && suggestedEmail.toLowerCase() !== normalizedEmail);

  const methodIndex = Math.max(
    0,
    SIGN_IN_METHODS.findIndex((item) => item.id === method)
  );

  const goToChapter = (nextIdx) => {
    const wrapped = (nextIdx + CHAPTERS.length) % CHAPTERS.length;
    setChapterIdx(wrapped);
  };

  const handleReelKeyDown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToChapter(chapterIdx + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToChapter(chapterIdx - 1);
    }
  };

  const finishLogin = async (resolvedEmail, profileObj, passwordValue = '') => {
    try {
      if (rememberMe) {
        window.localStorage.setItem(REMEMBER_EMAIL_KEY, resolvedEmail);
      } else {
        window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
    } catch {
      // Ignore storage errors
    }

    setSubmitting(true);
    setError('');
    const result = await onLogin?.(resolvedEmail, profileObj, passwordValue);
    if (result?.ok === false) {
      setSubmitting(false);
      triggerShake(result.error || 'Could not sign in right now. Please try again.');
      return;
    }

    const resolvedProfile = result?.profile || profileObj;
    const displayName = (resolvedProfile?.name || greetingName || 'Friend').split(' ')[0];
    window.setTimeout(() => {
      setSuccessName(displayName);
      redirectTimerRef.current = window.setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 950);
    }, 380);
  };

  const handleQuickSelectAccount = (account) => {
    if (!account?.email) return;
    setEmail(account.email);
    setEmailTouched(true);
    setError('');
    setMethod('password');
    pulseTyping();
    window.setTimeout(() => passwordInputRef.current?.focus(), 60);
  };

  const handleFillTestAccount = (autoSignIn = false) => {
    setEmail(TEST_ACCOUNT.email);
    setPassword(TEST_ACCOUNT.password);
    setEmailTouched(true);
    setError('');
    setMethod('password');
    pulseTyping();
    if (autoSignIn) {
      const { password: _unused, ...safeProfile } = TEST_ACCOUNT;
      finishLogin(TEST_ACCOUNT.email, safeProfile);
    } else {
      window.setTimeout(() => passwordInputRef.current?.focus(), 60);
    }
  };

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    setEmailTouched(true);
    if (!isEmailValid) {
      triggerShake('Please enter a valid email address.');
      return;
    }
    if (password.length < 4) {
      triggerShake('Please enter your password (at least 4 characters).');
      return;
    }
    finishLogin(email.trim(), matchedProfile, password);
  };

  const handleSendOtp = () => {
    setEmailTouched(true);
    if (!isEmailValid) {
      triggerShake('Enter a valid email address to request a 6-digit code.');
      return;
    }
    if (otpSent && otpCooldown > 0) return;
    setError('');
    setOtpSent(true);
    setOtpCooldown(30);
    setOtpDigits(['', '', '', '', '', '']);
    window.setTimeout(() => otpRefs[0].current?.focus(), 60);
  };

  const handleOtpChange = (index, rawValue) => {
    pulseTyping();
    const clean = rawValue.replace(/\D/g, '');
    if (clean.length > 1) {
      const next = ['', '', '', '', '', ''];
      for (let i = 0; i < 6; i += 1) next[i] = clean[i] || '';
      setOtpDigits(next);
      setError('');
      otpRefs[Math.min(clean.length - 1, 5)].current?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    setError('');
    if (clean && index < 5) otpRefs[index + 1].current?.focus();
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs[index - 1].current?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpRefs[index - 1].current?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      otpRefs[index + 1].current?.focus();
    }
  };

  const handleOtpSubmit = (e) => {
    e.preventDefault();
    if (!otpSent) {
      handleSendOtp();
      return;
    }
    const entered = otpDigits.join('');
    if (entered.length < 6) {
      triggerShake('Please enter all 6 digits of your verification code.');
      return;
    }
    triggerShake('Code verification is not available right now. Please sign in with your email and password.');
  };

  const handleMagicLinkSubmit = (e) => {
    e.preventDefault();
    setEmailTouched(true);
    if (!isEmailValid) {
      triggerShake('Please enter a valid email address for your sign-in link.');
      return;
    }
    setError('');
    setView('link-sent');
  };

  const handleForgotSubmit = (e) => {
    e.preventDefault();
    setEmailTouched(true);
    if (!isEmailValid) {
      triggerShake('Please enter a valid email address so we can prepare a reset link.');
      return;
    }
    setError('');
    setView('forgot-sent');
  };

  const currentChapter = CHAPTERS[chapterIdx];
  const savedAccounts = accounts.slice(0, 3);

  const leftPanel = (
    <div
      tabIndex={0}
      onKeyDown={handleReelKeyDown}
      aria-label="Family archive story reel"
      className="relative flex-1 flex flex-col justify-between p-8 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sienna"
    >
      {CHAPTERS.map((chapter, idx) => (
        <div
          key={chapter.index}
          className={`absolute inset-0 transition-opacity duration-700 ${
            idx === chapterIdx ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {imageFailed[chapter.index] ? (
            <div className="w-full h-full bg-gradient-to-br from-[#472D20] via-[#2B1F16] to-[#1D130D]" />
          ) : (
            <img
              src={chapter.image}
              alt={chapter.alt}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed((prev) => ({ ...prev, [chapter.index]: true }))}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-[#1D130D]/92 via-[#1D130D]/35 to-[#1D130D]/45" />

      {/* Top Reel Controls */}
      <div className="relative z-10 flex items-center justify-between gap-3 text-xs text-warm-white/90">
        <span className="tabular-nums tracking-wide">
          {currentChapter.index} / 0{CHAPTERS.length} · {currentChapter.label}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToChapter(chapterIdx - 1)}
            aria-label="Previous chapter"
            className="h-8 w-8 rounded-full bg-[#1D130D]/45 hover:bg-[#1D130D]/75 border border-warm-white/25 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setReelPaused((p) => !p)}
            aria-label={reelPaused ? 'Play story reel' : 'Pause story reel'}
            className="h-8 w-8 rounded-full bg-[#1D130D]/45 hover:bg-[#1D130D]/75 border border-warm-white/25 flex items-center justify-center transition-colors cursor-pointer"
          >
            {reelPaused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => goToChapter(chapterIdx + 1)}
            aria-label="Next chapter"
            className="h-8 w-8 rounded-full bg-[#1D130D]/45 hover:bg-[#1D130D]/75 border border-warm-white/25 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quote & Progress Rail */}
      <div className="relative z-10 space-y-6 text-warm-white">
        <blockquote
          className="font-serif text-2xl leading-snug auth-panel-enter"
          key={currentChapter.index}
        >
          {currentChapter.quote}
        </blockquote>
        <p className="text-xs text-warm-white/80">{currentChapter.meta}</p>

        <div
          className="grid grid-cols-4 gap-2 pt-2 border-t border-warm-white/20"
          role="tablist"
          aria-label="Archive chapters"
        >
          {CHAPTERS.map((chapter, idx) => {
            const active = idx === chapterIdx;
            const past = idx < chapterIdx;
            return (
              <button
                key={chapter.index}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goToChapter(idx)}
                className="text-left pt-2.5 group cursor-pointer"
              >
                <div className="h-[2px] w-full bg-warm-white/25 overflow-hidden rounded-full mb-2">
                  {active ? (
                    <div
                      key={`${chapter.index}-${reelPaused ? 'paused' : 'play'}`}
                      className={`h-full bg-warm-white ${reelPaused ? 'w-1/2' : 'chapter-progress-bar'}`}
                    />
                  ) : (
                    <div className={`h-full bg-warm-white/75 ${past ? 'w-full' : 'w-0'}`} />
                  )}
                </div>
                <span
                  className={`block text-[11px] tabular-nums transition-colors ${
                    active ? 'text-warm-white' : 'text-warm-white/60 group-hover:text-warm-white/90'
                  }`}
                >
                  {chapter.index}
                </span>
                <span
                  className={`block text-xs font-medium mt-0.5 truncate transition-colors ${
                    active ? 'text-warm-white' : 'text-warm-white/65 group-hover:text-warm-white/95'
                  }`}
                >
                  {chapter.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const errorBanner = error ? (
    <p
      role="alert"
      className="flex items-start gap-2 text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5"
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{error}</span>
    </p>
  ) : null;

  return (
    <AuthShell mode="login" leftPanel={leftPanel}>
      {successName ? (
        <div className="py-12 text-center space-y-5 auth-panel-enter">
          <div className="h-16 w-16 rounded-full bg-sienna text-warm-white mx-auto flex items-center justify-center seal-stamp-enter shadow-md">
            <Check className="w-8 h-8" />
          </div>
          <div>
            <p className="text-xs text-sienna font-medium mb-1">Archive unlocked</p>
            <h1 className="font-serif text-3xl text-espresso font-medium">
              Welcome back, {successName}
            </h1>
            <p className="text-sm text-umber mt-2">Opening your family space…</p>
          </div>
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              if (redirectTimerRef.current) window.clearTimeout(redirectTimerRef.current);
              navigate(redirectTo, { replace: true });
            }}
          >
            Enter now
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      ) : view === 'forgot' ? (
        <div className="space-y-5 auth-panel-enter">
          <button
            type="button"
            onClick={() => {
              setView('signin');
              setError('');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-umber hover:text-espresso cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to sign in
          </button>
          <div>
            <h1 className="font-serif text-3xl text-espresso font-medium">Reset your password</h1>
            <p className="text-sm text-umber mt-2">
              Enter your email address and we will prepare a reset link for your account.
            </p>
          </div>
          <form
            key={shakeKey}
            onSubmit={handleForgotSubmit}
            className={`space-y-4 ${error ? 'auth-shake' : ''}`}
          >
            <div>
              <label htmlFor="reset-email" className="block text-sm font-medium text-espresso mb-1.5">
                Email Address
              </label>
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError('');
                  pulseTyping();
                }}
                placeholder="you@example.com"
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
              />
              {showSuggestion && (
                <button
                  type="button"
                  onClick={() => setEmail(suggestedEmail)}
                  className="mt-1.5 text-xs text-sienna hover:underline cursor-pointer"
                >
                  Did you mean <strong>{suggestedEmail}</strong>?
                </button>
              )}
            </div>
            {errorBanner}
            <Button type="submit" variant="secondary" size="lg" className="w-full">
              Prepare Reset Link
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>
        </div>
      ) : view === 'forgot-sent' || view === 'link-sent' ? (
        <div className="py-8 space-y-5 auth-panel-enter">
          <div className="h-14 w-14 rounded-full bg-apricot text-sienna flex items-center justify-center seal-stamp-enter">
            <Mail className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-serif text-3xl text-espresso font-medium">
              {view === 'forgot-sent' ? 'Reset request ready' : 'Sign-in link ready'}
            </h1>
            <p className="text-sm text-umber leading-relaxed mt-2">
              {view === 'forgot-sent' ? 'Password reset emails' : 'One-click email sign-in links'} for{' '}
              <strong className="text-espresso">{email}</strong> is not available right now. Please sign in with your password.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setView('signin');
                setMethod('password');
                setError('');
              }}
            >
              Return to Sign In
            </Button>
            <Button
              variant="subtle"
              size="md"
              onClick={() => setView('signin')}
            >
              Use another email
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6 auth-panel-enter">
          <div className="space-y-3">
            <SoundwaveSignature
              active={isTyping || submitting}
              intensity={isTyping ? 0.92 : isEmailValid ? 0.62 : 0.35}
              label={
                isTyping
                  ? 'Typing…'
                  : matchedProfile
                    ? `Recognized ${matchedProfile.name || greetingName}`
                    : isEmailValid
                      ? 'Ready to sign in'
                      : 'Choose how you want to sign in'
              }
            />
            <div>
              <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium leading-tight">
                {greetingName ? `Welcome back, ${greetingName}` : 'Welcome back'}
              </h1>
              <p className="text-sm text-umber mt-1.5">
                Pick up right where your family left off.
              </p>
            </div>
          </div>

          {/* Saved family accounts quick-select (shown only when real saved accounts exist) */}
          {savedAccounts.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-taupe">Saved on this device</p>
              <div className="grid sm:grid-cols-2 gap-2">
                {savedAccounts.map((acc) => {
                  const selected = (acc.email || '').toLowerCase() === normalizedEmail;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => handleQuickSelectAccount(acc)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-apricot/70 border-sienna text-espresso'
                          : 'bg-cream border-sand-border hover:border-sand-strong text-espresso'
                      }`}
                    >
                      <span className="h-8 w-8 rounded-full bg-chestnut text-warm-white font-serif text-xs font-medium flex items-center justify-center shrink-0">
                        {getInitials(acc.name || acc.email)}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-medium truncate">
                          {acc.name || formatNameFromEmail(acc.email) || 'Member'}
                          {acc.isTestAccount ? ' · Test' : ''}
                        </span>
                        <span className="block text-[11px] text-taupe truncate">{acc.email}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ready-to-use Test Account helper */}
          <div className="rounded-xl bg-parchment/75 border border-sand-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-espresso">Test account ready</p>
              <p className="text-[11px] text-umber truncate tabular-nums mt-0.5">
                {TEST_ACCOUNT.email} · {TEST_ACCOUNT.password}
              </p>
              <p className="text-[11px] text-taupe mt-1">
                Browser-only demo; backend features require a cloud account.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleFillTestAccount(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sand-strong text-espresso bg-warm-white hover:bg-cream transition-colors cursor-pointer whitespace-nowrap"
              >
                Fill
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFillTestAccount(true)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-chestnut text-warm-white hover:bg-chestnut-hover transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign in as test
              </button>
            </div>
          </div>

          {/* Sliding 3-Way Sign-In Method Switch */}
          <div
            className="relative grid grid-cols-3 p-1 rounded-xl bg-parchment border border-sand-border"
            role="tablist"
            aria-label="Sign-in method"
          >
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-1 w-[calc(33.333%-2.67px)] rounded-lg bg-warm-white shadow-xs transition-transform duration-200 ease-out"
              style={{ transform: `translateX(${methodIndex * 100}%)` }}
            />
            {SIGN_IN_METHODS.map(({ id, label, icon: Icon }) => {
              const active = method === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMethod(id);
                    setError('');
                  }}
                  className={`relative z-10 inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-espresso' : 'text-umber hover:text-espresso'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {method === 'password' && (
            <form
              key={`pw-${shakeKey}`}
              onSubmit={handlePasswordSubmit}
              className={`space-y-4 auth-panel-enter ${error ? 'auth-shake' : ''}`}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <label htmlFor="login-email" className="block text-sm font-medium text-espresso">
                    Email Address
                  </label>
                  <div className="flex items-center gap-3">
                    {email && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmail('');
                          setPassword('');
                          setEmailTouched(false);
                          setError('');
                          try {
                            window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
                          } catch {
                            // Ignore
                          }
                        }}
                        className="text-xs text-taupe hover:text-espresso cursor-pointer whitespace-nowrap"
                      >
                        Not you? Clear
                      </button>
                    )}
                    {emailTouched && isEmailValid && (
                      <span className="text-xs text-[#4E6B47] inline-flex items-center gap-1 whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" /> Valid email
                      </span>
                    )}
                  </div>
                </div>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onBlur={() => setEmailTouched(true)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                    pulseTyping();
                  }}
                  placeholder="you@example.com"
                  className={`w-full px-4 py-2.5 rounded-xl bg-cream border text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none transition-colors ${
                    emailTouched && !isEmailValid ? 'border-[#B84A39]' : 'border-sand-strong'
                  }`}
                />
                {showSuggestion && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(suggestedEmail);
                      setError('');
                    }}
                    className="mt-1.5 text-xs text-sienna hover:underline cursor-pointer"
                  >
                    Did you mean <strong>{suggestedEmail}</strong>? Tap to fix
                  </button>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-sm font-medium text-espresso">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setView('forgot');
                      setError('');
                    }}
                    className="text-xs text-sienna hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onKeyUp={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                      pulseTyping();
                    }}
                    placeholder="Enter your password"
                    className="w-full px-4 py-2.5 pr-11 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-taupe hover:text-espresso cursor-pointer p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {capsLockOn && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-sienna mt-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Caps Lock is turned on.
                  </p>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-umber cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-sand-strong accent-[#C46838] h-4 w-4 cursor-pointer"
                />
                Remember my email on this device
              </label>

              {errorBanner}

              <Button type="submit" variant="primary" size="lg" disabled={submitting} className="w-full">
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </Button>
            </form>
          )}

          {method === 'otp' && (
            <form
              key={`otp-${shakeKey}`}
              onSubmit={handleOtpSubmit}
              className={`space-y-4 auth-panel-enter ${error ? 'auth-shake' : ''}`}
            >
              <div>
                <label htmlFor="otp-email" className="block text-sm font-medium text-espresso mb-1.5">
                  Email Address
                </label>
                <div className="flex gap-2">
                  <input
                    id="otp-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError('');
                      pulseTyping();
                    }}
                    placeholder="you@example.com"
                    className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                  />
                  <Button
                    type="button"
                    variant="subtle"
                    size="md"
                    disabled={otpSent && otpCooldown > 0}
                    onClick={handleSendOtp}
                  >
                    {!otpSent ? 'Send Code' : otpCooldown > 0 ? `Resend (${otpCooldown}s)` : 'Resend'}
                  </Button>
                </div>
                {showSuggestion && (
                  <button
                    type="button"
                    onClick={() => setEmail(suggestedEmail)}
                    className="mt-1.5 text-xs text-sienna hover:underline cursor-pointer"
                  >
                    Did you mean <strong>{suggestedEmail}</strong>?
                  </button>
                )}
              </div>

              {otpSent && (
                <div className="space-y-2.5 pt-1 auth-panel-enter">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-espresso">Enter 6-digit verification code</span>
                    <span className="text-taupe">Paste & arrow keys supported</span>
                  </div>
                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={otpRefs[idx]}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={digit}
                        aria-label={`Code digit ${idx + 1}`}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        className={`h-12 sm:h-14 text-center font-serif text-xl sm:text-2xl tabular-nums rounded-xl border text-espresso focus:border-sienna outline-none transition-colors ${
                          digit
                            ? 'bg-apricot/45 border-sienna'
                            : 'bg-cream border-sand-strong'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-taupe">
                    Enter the 6-digit code sent to your email address.
                  </p>
                </div>
              )}

              {errorBanner}

              <Button type="submit" variant="primary" size="lg" className="w-full">
                {otpSent ? 'Verify Code' : 'Request 6-Digit Code'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          )}

          {method === 'link' && (
            <form
              key={`link-${shakeKey}`}
              onSubmit={handleMagicLinkSubmit}
              className={`space-y-4 auth-panel-enter ${error ? 'auth-shake' : ''}`}
            >
              <p className="text-sm text-umber leading-relaxed">
                Skip typing a password — request a one-time sign-in link sent straight to your inbox when your email service is connected.
              </p>
              <div>
                <label htmlFor="link-email" className="block text-sm font-medium text-espresso mb-1.5">
                  Email Address
                </label>
                <input
                  id="link-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                    pulseTyping();
                  }}
                  placeholder="you@example.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                />
                {showSuggestion && (
                  <button
                    type="button"
                    onClick={() => setEmail(suggestedEmail)}
                    className="mt-1.5 text-xs text-sienna hover:underline cursor-pointer"
                  >
                    Did you mean <strong>{suggestedEmail}</strong>?
                  </button>
                )}
              </div>
              {errorBanner}
              <Button type="submit" variant="secondary" size="lg" className="w-full">
                Send Sign-In Link
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          )}

          <p className="pt-5 border-t border-sand-border/80 text-sm text-taupe">
            New to Yaadon Ka Safar?{' '}
            <Link to="/signup" className="text-sienna font-medium hover:underline">
              Create your family archive
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  );
}

export default Login;
