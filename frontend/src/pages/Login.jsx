import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
} from 'lucide-react';
import { Button } from '../components/Button';
import { FAMILY_IMAGES } from '../data/familyMembers';

const REMEMBER_EMAIL_KEY = 'yaadon_remembered_email';
const DEMO_OTP = '2468';

const STORY_SLIDES = [
  {
    image: FAMILY_IMAGES.weddingAlbum,
    alt: 'Open heirloom family photo album and ribbon-tied letters on warm linen',
    kicker: 'Varanasi · 1969',
    quote: '“Keep a jasmine sprig inside this envelope so the room smells like home.”',
    author: 'From the ribbon-tied railway letters',
  },
  {
    image: FAMILY_IMAGES.heroVeranda,
    alt: 'Multi-generational Indian family looking through a vintage photo album on a veranda',
    kicker: 'Jaipur · 2023',
    quote: '“When Aarav pointed to the cricket photo, Dadaji remembered a story we had never heard.”',
    author: 'Sunday afternoon veranda reunion',
  },
  {
    image: FAMILY_IMAGES.grandmotherKitchen,
    alt: 'Grandmother and granddaughter rolling warm flatbread in a sunlit heritage kitchen',
    kicker: 'Jaipur · 2024',
    quote: '“A round roti is never about perfection. It is about the warmth of the kitchen.”',
    author: 'Kamla Devi Verma (Dadi)',
  },
];

export function Login({ members = [], onLogin }) {
  const navigate = useNavigate();

  // Quick account options pulled from family members
  const quickProfiles = [
    members.find((m) => m.id === 'mem-5') || {
      id: 'mem-5',
      name: 'Ananya Verma',
      relation: 'Family Keeper',
      location: 'Bengaluru, India',
      email: 'ananya.verma@example.com',
      initials: 'AV',
      avatarBg: '#C48B68',
    },
    members.find((m) => m.id === 'mem-1') || {
      id: 'mem-1',
      name: 'Harishchandra Verma',
      relation: 'Dadaji',
      location: 'Jaipur, Rajasthan',
      email: 'harish.verma@example.com',
      avatarUrl: FAMILY_IMAGES.grandfatherPortrait,
      initials: 'HV',
      avatarBg: '#D8BFA8',
    },
    members.find((m) => m.id === 'mem-2') || {
      id: 'mem-2',
      name: 'Kamla Devi Verma',
      relation: 'Dadi',
      location: 'Jaipur, Rajasthan',
      email: 'kamla.verma@example.com',
      avatarUrl: FAMILY_IMAGES.grandmotherKitchen,
      initials: 'KD',
      avatarBg: '#C8A586',
    },
  ];

  // Carousel state
  const [slideIdx, setSlideIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  // Auth flow state: 'signin' | 'forgot' | 'forgot-sent'
  const [view, setView] = useState('signin');
  // Method tab: 'password' | 'otp'
  const [method, setMethod] = useState('password');

  // Form state
  const [selectedProfileId, setSelectedProfileId] = useState(quickProfiles[0].id);
  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || quickProfiles[0].email;
    } catch {
      return quickProfiles[0].email;
    }
  });
  const [password, setPassword] = useState('family-archive');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [emailTouched, setEmailTouched] = useState(false);

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const otpRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];

  // Feedback state
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successName, setSuccessName] = useState('');

  // Auto-advance memory slideshow when not hovered
  useEffect(() => {
    if (carouselPaused) return undefined;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % STORY_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  const activeProfile =
    quickProfiles.find((p) => p.id === selectedProfileId) ||
    quickProfiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const handleSelectProfile = (profile) => {
    setSelectedProfileId(profile.id);
    setEmail(profile.email);
    setPassword('family-archive');
    setError('');
    setEmailTouched(false);
    setView('signin');
    if (method === 'otp') {
      setOtpSent(false);
      setOtpDigits(['', '', '', '']);
    }
  };

  const finishLogin = (resolvedEmail, profileObj) => {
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
    const displayName = (profileObj?.name || 'Friend').split(' ')[0];

    window.setTimeout(() => {
      setSuccessName(displayName);
      onLogin?.(resolvedEmail, profileObj);
      window.setTimeout(() => {
        navigate('/dashboard');
      }, 450);
    }, 550);
  };

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    setEmailTouched(true);

    if (!isEmailValid) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 4) {
      setError('Please enter your password (at least 4 characters).');
      return;
    }

    finishLogin(email.trim(), activeProfile);
  };

  const handleSendOtp = () => {
    setEmailTouched(true);
    if (!isEmailValid) {
      setError('Enter a valid email address to receive your one-time code.');
      return;
    }
    setError('');
    setOtpSent(true);
    setOtpDigits(['', '', '', '']);
    window.setTimeout(() => otpRefs[0].current?.focus(), 60);
  };

  const handleOtpChange = (index, rawValue) => {
    const clean = rawValue.replace(/\D/g, '');
    if (clean.length > 1) {
      // Support pasting a 4-digit code
      const next = ['', '', '', ''];
      for (let i = 0; i < 4; i += 1) next[i] = clean[i] || '';
      setOtpDigits(next);
      setError('');
      const focusIdx = Math.min(clean.length - 1, 3);
      otpRefs[focusIdx].current?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    setError('');

    if (clean && index < 3) {
      otpRefs[index + 1].current?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs[index - 1].current?.focus();
    }
  };

  const handleOtpSubmit = (e) => {
    e.preventDefault();
    if (!otpSent) {
      handleSendOtp();
      return;
    }
    const entered = otpDigits.join('');
    if (entered.length < 4) {
      setError('Please enter all 4 digits of the verification code.');
      return;
    }
    if (entered !== DEMO_OTP) {
      setError(`Invalid demo code. Use ${DEMO_OTP} to sign in.`);
      return;
    }
    finishLogin(email.trim(), activeProfile);
  };

  const handleForgotSubmit = (e) => {
    e.preventDefault();
    setEmailTouched(true);
    if (!isEmailValid) {
      setError('Please enter a valid email address so we can send the reset link.');
      return;
    }
    setError('');
    setView('forgot-sent');
  };

  const currentSlide = STORY_SLIDES[slideIdx];

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <header className="h-16 px-5 sm:px-8 border-b border-sand-border flex items-center justify-between bg-cream">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-umber hover:text-espresso transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>
        <Link to="/" className="font-serif text-xl text-espresso whitespace-nowrap">
          Yaadon Ka Safar
        </Link>
        <Link
          to="/signup"
          className="text-sm font-medium text-sienna hover:text-sienna-hover transition-colors whitespace-nowrap hidden sm:inline"
        >
          Create Account
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 py-8 sm:py-10">
        <div className="w-full max-w-[1040px] card-heirloom rounded-3xl overflow-hidden grid lg:grid-cols-12 items-stretch">
          {/* Left Interactive Memory Carousel */}
          <div
            className="lg:col-span-5 relative hidden lg:flex flex-col justify-between min-h-[580px] bg-espresso overflow-hidden"
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
          >
            {STORY_SLIDES.map((slide, idx) => (
              <img
                key={slide.kicker}
                src={slide.image}
                alt={slide.alt}
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
                  idx === slideIdx ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              />
            ))}

            <div className="relative z-10 p-6 flex items-center justify-between">
              <span className="text-xs font-medium text-warm-white/90 drop-shadow-sm tabular-nums">
                {currentSlide.kicker}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSlideIdx((prev) => (prev - 1 + STORY_SLIDES.length) % STORY_SLIDES.length)
                  }
                  aria-label="Previous memory photo"
                  className="h-8 w-8 rounded-full bg-espresso/45 hover:bg-espresso/70 text-warm-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % STORY_SLIDES.length)}
                  aria-label="Next memory photo"
                  className="h-8 w-8 rounded-full bg-espresso/45 hover:bg-espresso/70 text-warm-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative z-10 bg-gradient-to-t from-[#1D130D]/92 via-[#1D130D]/55 to-transparent p-8 pt-28 text-warm-white">
              <p className="font-serif text-xl xl:text-2xl leading-snug">
                {currentSlide.quote}
              </p>
              <p className="text-xs text-warm-white/80 mt-2.5">{currentSlide.author}</p>

              <div className="flex items-center gap-2 mt-5" role="tablist" aria-label="Memory previews">
                {STORY_SLIDES.map((s, idx) => (
                  <button
                    key={s.kicker}
                    type="button"
                    role="tab"
                    aria-selected={idx === slideIdx}
                    aria-label={`Show story ${idx + 1}`}
                    onClick={() => setSlideIdx(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === slideIdx ? 'w-7 bg-warm-white' : 'w-2 bg-warm-white/45 hover:bg-warm-white/75'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right Interactive Sign-In Panel */}
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-11 flex flex-col justify-center">
            {successName ? (
              <div className="py-12 text-center space-y-4">
                <div className="h-14 w-14 rounded-full bg-apricot text-sienna mx-auto flex items-center justify-center">
                  <Check className="w-7 h-7" />
                </div>
                <h1 className="font-serif text-3xl text-espresso font-medium">
                  Welcome home, {successName}
                </h1>
                <p className="text-sm text-umber">Opening The Verma Family Archive…</p>
              </div>
            ) : view === 'forgot' ? (
              <div className="space-y-5">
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
                  <h1 className="font-serif text-3xl text-espresso font-medium">
                    Reset your password
                  </h1>
                  <p className="text-sm text-umber mt-2">
                    Enter your family account email and we will prepare a reset link (demo preview).
                  </p>
                </div>

                <form onSubmit={handleForgotSubmit} className="space-y-4">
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
                      }}
                      className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                    />
                  </div>
                  {error && (
                    <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
                      {error}
                    </p>
                  )}
                  <Button type="submit" variant="secondary" size="lg" className="w-full">
                    Send Reset Link
                  </Button>
                </form>
              </div>
            ) : view === 'forgot-sent' ? (
              <div className="py-6 space-y-4">
                <div className="h-12 w-12 rounded-full bg-apricot text-sienna flex items-center justify-center">
                  <Mail className="w-5 h-5" />
                </div>
                <h1 className="font-serif text-3xl text-espresso font-medium">
                  Check your inbox
                </h1>
                <p className="text-sm text-umber leading-relaxed">
                  In a live setup, a password reset link would be sent to{' '}
                  <strong className="text-espresso">{email}</strong>. For this frontend preview,
                  you can return and sign in anytime with demo credentials.
                </p>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setView('signin');
                    setError('');
                  }}
                >
                  Return to Sign In
                </Button>
              </div>
            ) : (
              <div>
                <p className="text-xs text-sienna font-medium mb-1.5">Member Sign In</p>
                <h1 className="font-serif text-3xl text-espresso font-medium">
                  {activeProfile
                    ? `Welcome back, ${activeProfile.name.split(' ')[0]}`
                    : 'Sign in to your archive'}
                </h1>
                <p className="text-sm text-umber mt-1.5">
                  Pick a family profile to auto-fill, or enter your details below.
                </p>

                {/* Interactive Quick Family Profile Switcher */}
                <div className="mt-5 mb-6 grid grid-cols-3 gap-2.5">
                  {quickProfiles.map((profile) => {
                    const selected = selectedProfileId === profile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => handleSelectProfile(profile)}
                        className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 min-w-0 ${
                          selected
                            ? 'bg-apricot/80 border-sienna'
                            : 'bg-cream border-sand-border hover:border-sand-strong'
                        }`}
                      >
                        {profile.avatarUrl ? (
                          <img
                            src={profile.avatarUrl}
                            alt={profile.name}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-full object-cover shrink-0 border border-sand-border"
                          />
                        ) : (
                          <span
                            className="h-9 w-9 rounded-full shrink-0 flex items-center justify-center font-serif text-xs font-medium text-espresso"
                            style={{ backgroundColor: profile.avatarBg }}
                          >
                            {profile.initials}
                          </span>
                        )}
                        <span className="min-w-0 hidden sm:block">
                          <span className="block text-xs font-medium text-espresso truncate">
                            {profile.name.split(' ')[0]}
                          </span>
                          <span className="block text-[11px] text-taupe truncate">
                            {profile.relation.split('(')[0].trim()}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Sign-In Method Segmented Switch */}
                <div className="inline-flex p-1 rounded-xl bg-parchment border border-sand-border mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('password');
                      setError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      method === 'password'
                        ? 'bg-warm-white text-espresso shadow-xs'
                        : 'text-umber hover:text-espresso'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('otp');
                      setError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      method === 'otp'
                        ? 'bg-warm-white text-espresso shadow-xs'
                        : 'text-umber hover:text-espresso'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    One-Time Code
                  </button>
                </div>

                {method === 'password' ? (
                  <form onSubmit={handlePasswordSubmit} className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="login-email" className="block text-sm font-medium text-espresso">
                          Email Address
                        </label>
                        {emailTouched && isEmailValid && (
                          <span className="text-[11px] text-[#4E6B47] inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> Valid email
                          </span>
                        )}
                      </div>
                      <input
                        id="login-email"
                        type="email"
                        value={email}
                        onBlur={() => setEmailTouched(true)}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setSelectedProfileId('');
                          setError('');
                        }}
                        placeholder="you@example.com"
                        className={`w-full px-4 py-2.5 rounded-xl bg-cream border text-sm text-espresso focus:border-sienna outline-none transition-colors ${
                          emailTouched && !isEmailValid ? 'border-[#B84A39]' : 'border-sand-strong'
                        }`}
                      />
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
                          className="text-xs text-sienna hover:text-sienna-hover cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onKeyUp={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setError('');
                          }}
                          className="w-full px-4 py-2.5 pr-11 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-taupe hover:text-espresso cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {capsLockOn && (
                        <p className="text-[11px] text-sienna mt-1">Caps Lock is turned on.</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 text-xs text-umber cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="rounded border-sand-strong accent-[#C46838] h-4 w-4 cursor-pointer"
                        />
                        Remember my email on this device
                      </label>
                    </div>

                    {error && (
                      <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
                        {error}
                      </p>
                    )}

                    <Button
                      type="submit"
                      variant="secondary"
                      size="lg"
                      disabled={submitting}
                      className="w-full mt-1"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Opening your family space…
                        </>
                      ) : (
                        'Sign In to Family Space'
                      )}
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleOtpSubmit} className="space-y-4">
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
                          }}
                          className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                        />
                        <Button type="button" variant="subtle" size="md" onClick={handleSendOtp}>
                          {otpSent ? 'Resend' : 'Send Code'}
                        </Button>
                      </div>
                    </div>

                    {otpSent && (
                      <div className="space-y-2.5 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-espresso">Enter 4-digit code</span>
                          <button
                            type="button"
                            onClick={() => {
                              setOtpDigits(DEMO_OTP.split(''));
                              setError('');
                            }}
                            className="text-sienna hover:underline cursor-pointer tabular-nums"
                          >
                            Auto-fill demo code ({DEMO_OTP})
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          {otpDigits.map((digit, idx) => (
                            <input
                              key={idx}
                              ref={otpRefs[idx]}
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={digit}
                              aria-label={`Code digit ${idx + 1}`}
                              onChange={(e) => handleOtpChange(idx, e.target.value)}
                              onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                              className="w-14 h-14 text-center font-serif text-2xl tabular-nums rounded-2xl bg-cream border border-sand-strong text-espresso focus:border-sienna outline-none"
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {error && (
                      <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
                        {error}
                      </p>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      disabled={submitting}
                      className="w-full"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Verifying code…
                        </>
                      ) : otpSent ? (
                        'Verify & Enter Family Space'
                      ) : (
                        'Send One-Time Code'
                      )}
                    </Button>
                  </form>
                )}

                <p className="mt-6 pt-5 border-t border-sand-border text-sm text-taupe">
                  New to Yaadon Ka Safar?{' '}
                  <Link to="/signup" className="text-sienna font-medium hover:underline">
                    Create a family account
                  </Link>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default Login;
