import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCw,
} from 'lucide-react';
import { AuthShell, getSuggestedEmail, SoundwaveSignature } from '../components/AuthShell';
import { Button } from '../components/Button';
import { FAMILY_IMAGES, TEST_ACCOUNT } from '../data/familyMembers';

const ROLE_OPTIONS = [
  { id: 'Family Keeper', label: 'Family Keeper', hint: 'Organize & invite relatives' },
  { id: 'Storyteller', label: 'Storyteller', hint: 'Share memories & voices' },
  { id: 'Archivist', label: 'Archivist', hint: 'Preserve photos & letters' },
  { id: 'Listener', label: 'Listener', hint: 'Explore & revisit stories' },
];

const LANGUAGE_OPTIONS = [
  { id: 'English', label: 'English', greeting: 'Welcome' },
  { id: 'Hindi', label: 'Hindi', greeting: 'नमस्ते' },
  { id: 'Bengali', label: 'Bengali', greeting: 'নমস্কার' },
  { id: 'Tamil', label: 'Tamil', greeting: 'வணக்கம்' },
  { id: 'Marathi', label: 'Marathi', greeting: 'नमस्कार' },
  { id: 'Gujarati', label: 'Gujarati', greeting: 'નમસ્તે' },
  { id: 'Punjabi', label: 'Punjabi', greeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ' },
];

const CITY_SUGGESTIONS = ['Jaipur', 'Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Ahmedabad', 'Lucknow', 'London'];

const COVER_CHOICES = [
  { id: 'album', label: 'Album', image: FAMILY_IMAGES.weddingAlbum },
  { id: 'veranda', label: 'Veranda', image: FAMILY_IMAGES.heroVeranda },
  { id: 'kitchen', label: 'Kitchen', image: FAMILY_IMAGES.grandmotherKitchen },
  { id: 'courtyard', label: 'Courtyard', image: FAMILY_IMAGES.vintageCourtyard },
];

const PASS_ACCENTS = [
  { id: 'sienna', label: 'Sienna', bg: '#C46838', text: '#C46838' },
  { id: 'chestnut', label: 'Chestnut', bg: '#5B3A29', text: '#5B3A29' },
  { id: 'forest', label: 'Forest', bg: '#3E5B45', text: '#3E5B45' },
  { id: 'lapis', label: 'Indigo', bg: '#2C4268', text: '#2C4268' },
];

const STEPS = [
  { num: 1, title: 'Your Details' },
  { num: 2, title: 'Roots & Language' },
  { num: 3, title: 'Security' },
];

function evaluatePassword(pw) {
  const checks = [
    { id: 'len', label: '8+ characters', ok: pw.length >= 8 },
    { id: 'case', label: 'Upper & lowercase', ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { id: 'num', label: 'Contains a number', ok: /\d/.test(pw) },
    { id: 'sym', label: 'Special symbol', ok: /[^A-Za-z0-9]/.test(pw) },
  ];
  const score = checks.filter((c) => c.ok).length;
  const label =
    score === 0 ? 'Add a password' : score === 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';
  return { checks, score, label };
}

function generateStrongPassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;

  const pick = (pool, rnd) => pool[rnd % pool.length];
  const bytes = new Uint32Array(14);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 10000);
  }

  const chars = [
    pick(upper, bytes[0]),
    pick(lower, bytes[1]),
    pick(digits, bytes[2]),
    pick(symbols, bytes[3]),
  ];
  for (let i = 4; i < 14; i += 1) chars.push(pick(all, bytes[i]));

  // Shuffle deterministically with bytes
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = bytes[i % bytes.length] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function Signup({ onSignup, onUseTestAccount }) {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [role, setRole] = useState('Family Keeper');
  const [language, setLanguage] = useState('English');
  const [location, setLocation] = useState('');
  const [motto, setMotto] = useState('');
  const [coverId, setCoverId] = useState('album');
  const [accentId, setAccentId] = useState('sienna');
  const [coverFailed, setCoverFailed] = useState({});

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [copiedPw, setCopiedPw] = useState(false);
  const [agreed, setAgreed] = useState(true);

  const [isFlipped, setIsFlipped] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [stamped, setStamped] = useState(false);
  const [redirectPaused, setRedirectPaused] = useState(false);
  const [redirectCountdown, setRedirectCountdown] = useState(3);
  const copyTimerRef = useRef(null);

  const selectedLanguage = LANGUAGE_OPTIONS.find((l) => l.id === language) || LANGUAGE_OPTIONS[0];
  const selectedCover = COVER_CHOICES.find((c) => c.id === coverId) || COVER_CHOICES[0];
  const selectedAccent = PASS_ACCENTS.find((a) => a.id === accentId) || PASS_ACCENTS[0];
  const pwStats = useMemo(() => evaluatePassword(password), [password]);
  const currentYear = new Date().getFullYear();

  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'YK';
    return parts
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();
  }, [name]);

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const suggestedEmail = getSuggestedEmail(email);
  const showSuggestion = Boolean(
    suggestedEmail && suggestedEmail.toLowerCase() !== email.trim().toLowerCase()
  );

  useEffect(() => {
    if (!stamped || redirectPaused) return undefined;
    if (redirectCountdown <= 0) {
      navigate('/create-space');
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setRedirectCountdown((c) => c - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [stamped, redirectPaused, redirectCountdown, navigate]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const triggerShake = (message) => {
    setError(message);
    setShakeKey((k) => k + 1);
  };

  const handlePassMove = (e) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 8, ry: px * 10 });
  };

  const handlePassLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const handleGeneratePassword = () => {
    const next = generateStrongPassword();
    setPassword(next);
    setConfirmPassword(next);
    setShowPassword(true);
    setError('');
  };

  const handleCopyPassword = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopiedPw(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedPw(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleNext = () => {
    setError('');
    if (step === 1) {
      setEmailTouched(true);
      if (name.trim().length < 2) {
        triggerShake('Please enter your full name to personalize your archive pass.');
        return;
      }
      if (!isEmailValid) {
        triggerShake('Please enter a valid email address.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
    }
  };

  const handleTestAccountAction = (autoEnter) => {
    setError('');
    if (autoEnter && onUseTestAccount) {
      onUseTestAccount();
      navigate('/dashboard');
      return;
    }
    setName(TEST_ACCOUNT.name);
    setEmail(TEST_ACCOUNT.email);
    setEmailTouched(true);
    setRole(TEST_ACCOUNT.relation);
    setLanguage(TEST_ACCOUNT.language);
    setLocation('Jaipur');
    setPassword(TEST_ACCOUNT.password);
    setConfirmPassword(TEST_ACCOUNT.password);
    setAgreed(true);
    setStep(1);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (step < 3) {
      handleNext();
      return;
    }
    if (password.length < 8) {
      triggerShake('Please choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      triggerShake('Passwords do not match yet. Please double-check both fields.');
      return;
    }
    if (!agreed) {
      triggerShake('Please confirm you want to create your private family account.');
      return;
    }

    setError('');
    setSubmitting(true);
    const result = await onSignup?.(name.trim(), email.trim(), {
      relation: role,
      language,
      location: location.trim(),
      password,
    });
    setSubmitting(false);
    if (result?.ok === false) {
      triggerShake(result.error || 'Could not create your account. Please try again.');
      return;
    }

    setIsFlipped(false);
    setStamped(true);
  };

  // Interactive 3D-Flip + Tilt Heirloom Archive Pass
  const leftPanel = (
    <div className="relative flex-1 flex flex-col justify-between p-8">
      {coverFailed[selectedCover.id] ? (
        <div className="absolute inset-0 bg-gradient-to-br from-[#472D20] via-[#2B1F16] to-[#1D130D]" />
      ) : (
        <img
          src={selectedCover.image}
          alt={`${selectedCover.label} archive cover`}
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed((prev) => ({ ...prev, [selectedCover.id]: true }))}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#1D130D]/55 via-[#1D130D]/42 to-[#1D130D]/90" />

      <div className="relative z-10 flex items-center justify-between text-xs text-warm-white/90">
        <span>Live Pass Preview</span>
        <button
          type="button"
          onClick={() => setIsFlipped((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1D130D]/45 hover:bg-[#1D130D]/75 border border-warm-white/25 text-warm-white transition-colors cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
          {isFlipped ? 'View Front' : 'Flip Pass'}
        </button>
      </div>

      {/* Interactive Tilt & Flip Card */}
      <div
        className="relative z-10 my-auto pass-scene cursor-pointer"
        onMouseMove={handlePassMove}
        onMouseLeave={handlePassLeave}
        onClick={() => setIsFlipped((prev) => !prev)}
        role="button"
        tabIndex={0}
        aria-label={isFlipped ? 'Show front of archive pass' : 'Flip archive pass to view details'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsFlipped((prev) => !prev);
          }
        }}
      >
        <div
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 300ms ease-out' : 'transform 80ms linear',
          }}
        >
          <div className={`pass-card-3d min-h-[246px] ${isFlipped ? 'is-flipped' : ''}`}>
            {/* Front Face */}
            <div className="pass-face absolute inset-0 rounded-2xl bg-[#FBF8F3]/95 backdrop-blur-sm border border-[#E3D7C6] p-6 shadow-xl text-espresso flex flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div
                  className="h-12 w-12 rounded-full text-warm-white font-serif text-lg font-medium flex items-center justify-center shrink-0 transition-colors"
                  style={{ backgroundColor: selectedAccent.bg }}
                >
                  {initials}
                </div>
                <div className="text-right">
                  <p
                    className="font-serif text-lg leading-none transition-colors"
                    style={{ color: selectedAccent.text }}
                  >
                    {selectedLanguage.greeting}
                  </p>
                  <p className="text-[11px] text-taupe mt-1 tabular-nums">
                    Archive Pass · Est. {currentYear}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-sand-border">
                <p className="font-serif text-2xl text-espresso leading-snug break-words">
                  {name.trim() || 'Your Name'}
                </p>
                <p className="text-xs text-umber mt-1">
                  {role}
                  {location.trim() ? ` · ${location.trim()}` : ''}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs text-taupe pt-3 border-t border-sand-border/80">
                <span className="truncate">{selectedLanguage.label}</span>
                <span className="shrink-0">Step {stamped ? '3' : step} of 3</span>
              </div>

              {stamped && (
                <div
                  className="absolute -top-3 -right-3 h-16 w-16 rounded-full text-warm-white flex flex-col items-center justify-center shadow-lg seal-stamp-enter border-2 border-warm-white"
                  style={{ backgroundColor: selectedAccent.bg }}
                >
                  <Check className="w-6 h-6" />
                  <span className="text-[9px] font-medium tracking-wide">Ready</span>
                </div>
              )}
            </div>

            {/* Back Face */}
            <div className="pass-face pass-face-back absolute inset-0 rounded-2xl bg-[#2B1F16] border border-[#564234] p-6 shadow-xl text-warm-white flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-warm-white/75 pb-3 border-b border-warm-white/15">
                <span>Yaadon Ka Safar</span>
                <span className="tabular-nums">Member Card</span>
              </div>

              <div className="space-y-2.5">
                <p className="font-serif text-lg leading-snug text-warm-white">
                  {motto.trim()
                    ? `“${motto.trim()}”`
                    : '“Keeping family voices and stories safe for the next generation.”'}
                </p>
                <p className="text-xs text-warm-white/70 truncate">
                  {email.trim() || 'your.email@example.com'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-y-1.5 text-[11px] text-warm-white/80 pt-3 border-t border-warm-white/15">
                <span>· Voice recording</span>
                <span>· Shared photo album</span>
                <span>· Family timeline</span>
                <span>· Multilingual stories</span>
              </div>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-warm-white/65 text-center mt-3">
          Move cursor to tilt · Click card to flip
        </p>
      </div>

      {/* Accent Ink & Cover Photo Controls */}
      <div className="relative z-10 space-y-3 text-warm-white">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-warm-white/80">Pass accent</span>
          <div className="flex items-center gap-2">
            {PASS_ACCENTS.map((accent) => {
              const active = accent.id === accentId;
              return (
                <button
                  key={accent.id}
                  type="button"
                  onClick={() => setAccentId(accent.id)}
                  aria-label={`Set pass accent to ${accent.label}`}
                  className={`h-6 w-6 rounded-full border-2 transition-transform cursor-pointer ${
                    active ? 'border-warm-white scale-110' : 'border-warm-white/40 hover:scale-105'
                  }`}
                  style={{ backgroundColor: accent.bg }}
                />
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-warm-white/80">Cover photo</p>
          <div className="grid grid-cols-4 gap-1.5">
            {COVER_CHOICES.map((cover) => {
              const active = cover.id === coverId;
              return (
                <button
                  key={cover.id}
                  type="button"
                  onClick={() => setCoverId(cover.id)}
                  className={`py-1.5 px-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer truncate ${
                    active
                      ? 'bg-warm-white text-espresso border-warm-white'
                      : 'bg-[#1D130D]/45 text-warm-white/85 border-warm-white/30 hover:bg-[#1D130D]/65'
                  }`}
                >
                  {cover.label}
                </button>
              );
            })}
          </div>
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
    <AuthShell mode="signup" leftPanel={leftPanel}>
      {stamped ? (
        <div className="py-10 text-center space-y-5 auth-panel-enter">
          <div
            className="h-16 w-16 rounded-full text-warm-white mx-auto flex items-center justify-center seal-stamp-enter shadow-md"
            style={{ backgroundColor: selectedAccent.bg }}
          >
            <Check className="w-8 h-8" />
          </div>
          <div>
            <p className="text-xs font-medium mb-1" style={{ color: selectedAccent.text }}>
              Archive pass ready
            </p>
            <h1 className="font-serif text-3xl text-espresso font-medium">
              {selectedLanguage.greeting}, {name.trim().split(' ')[0]}
            </h1>
            <p className="text-sm text-umber mt-2">
              {redirectPaused
                ? 'Choose where you would like to begin.'
                : `Opening Create Family Space in ${redirectCountdown}s…`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button variant="primary" size="md" onClick={() => navigate('/create-space')}>
              Create Family Space
              <ArrowRight className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="md" onClick={() => navigate('/dashboard')}>
              Go to Dashboard
            </Button>
            {!redirectPaused && (
              <button
                type="button"
                onClick={() => setRedirectPaused(true)}
                className="text-xs text-taupe hover:text-espresso underline cursor-pointer px-2"
              >
                Pause redirect
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Ready-to-use Test Account helper (demo data loads only for this account) */}
          <div className="rounded-xl bg-parchment/75 border border-sand-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-espresso">Test account ready (includes demo data)</p>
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
                onClick={() => handleTestAccountAction(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sand-strong text-espresso bg-warm-white hover:bg-cream transition-colors cursor-pointer whitespace-nowrap"
              >
                Fill
              </button>
              <button
                type="button"
                onClick={() => handleTestAccountAction(true)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-chestnut text-warm-white hover:bg-chestnut-hover transition-colors cursor-pointer whitespace-nowrap"
              >
                Try test account
              </button>
            </div>
          </div>

          {/* Interactive Step Progress Rail */}
          <div className="grid grid-cols-3 gap-3">
            {STEPS.map((s) => {
              const active = step === s.num;
              const done = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => {
                    if (s.num < step) {
                      setError('');
                      setStep(s.num);
                    }
                  }}
                  disabled={s.num > step}
                  className={`text-left pt-2.5 border-t-2 transition-colors ${
                    active
                      ? 'border-sienna text-espresso'
                      : done
                        ? 'border-chestnut text-umber cursor-pointer hover:text-espresso'
                        : 'border-sand-border text-taupe cursor-default'
                  }`}
                >
                  <span className="block text-[11px] tabular-nums">
                    {done ? `0${s.num} · Done` : `0${s.num}`}
                  </span>
                  <span className="block text-xs font-medium mt-0.5 truncate">{s.title}</span>
                </button>
              );
            })}
          </div>

          <form
            key={`step-${step}-${shakeKey}`}
            onSubmit={handleSubmit}
            className={`space-y-5 ${error ? 'auth-shake' : ''}`}
          >
            {step === 1 && (
              <div className="space-y-5 auth-panel-enter">
                <div>
                  <h1 className="font-serif text-3xl text-espresso font-medium">
                    Begin your family archive
                  </h1>
                  <p className="text-sm text-umber mt-1.5">
                    Create your personal pass to gather voices, stories, and keepsakes.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="signup-name" className="block text-sm font-medium text-espresso mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setError('');
                      }}
                      placeholder="e.g., Priya Sharma"
                      className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <label htmlFor="signup-email" className="block text-sm font-medium text-espresso">
                        Email Address
                      </label>
                      {emailTouched && isEmailValid && (
                        <span className="text-xs text-[#4E6B47] inline-flex items-center gap-1 whitespace-nowrap">
                          <Check className="w-3.5 h-3.5" /> Valid
                        </span>
                      )}
                    </div>
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onBlur={() => setEmailTouched(true)}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setError('');
                      }}
                      placeholder="you@example.com"
                      className={`w-full px-4 py-2.5 rounded-xl bg-cream border text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none ${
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
                        Did you mean <strong>{suggestedEmail}</strong>?
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-espresso mb-2">
                    Your role in the family
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {ROLE_OPTIONS.map((opt) => {
                      const active = role === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRole(opt.id)}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                            active
                              ? 'bg-apricot/75 border-sienna text-espresso'
                              : 'bg-cream border-sand-border text-umber hover:border-sand-strong'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-espresso">{opt.label}</span>
                            <span className="block text-xs text-taupe mt-0.5">{opt.hint}</span>
                          </span>
                          {active && <Check className="w-4 h-4 text-sienna shrink-0 mt-0.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5 auth-panel-enter">
                <div>
                  <h1 className="font-serif text-3xl text-espresso font-medium">
                    Roots & story language
                  </h1>
                  <p className="text-sm text-umber mt-1.5">
                    Pick the greeting and hometown shown on your live Archive Pass.
                  </p>
                </div>

                <div>
                  <span className="block text-sm font-medium text-espresso mb-2">
                    Preferred story language
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {LANGUAGE_OPTIONS.map((lang) => {
                      const active = language === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => setLanguage(lang.id)}
                          className={`py-2.5 px-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-chestnut text-warm-white border-chestnut'
                              : 'bg-cream text-espresso border-sand-border hover:border-sand-strong'
                          }`}
                        >
                          <span
                            className={`block text-xs font-medium truncate ${
                              active ? 'text-warm-white' : 'text-espresso'
                            }`}
                          >
                            {lang.label}
                          </span>
                          <span
                            className={`block text-xs mt-0.5 truncate ${
                              active ? 'text-warm-white/80' : 'text-taupe'
                            }`}
                          >
                            {lang.greeting}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-location" className="block text-sm font-medium text-espresso mb-1.5">
                    City or family roots <span className="text-taupe font-normal">(optional)</span>
                  </label>
                  <input
                    id="signup-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Jaipur, Rajasthan"
                    className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {CITY_SUGGESTIONS.map((city) => {
                      const selected = location.trim().toLowerCase() === city.toLowerCase();
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() => setLocation(city)}
                          className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-apricot border-sienna text-espresso font-medium'
                              : 'bg-parchment/70 border-sand-border text-umber hover:border-sand-strong'
                          }`}
                        >
                          {city}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-motto" className="block text-sm font-medium text-espresso mb-1.5">
                    Short family note for card back <span className="text-taupe font-normal">(optional)</span>
                  </label>
                  <input
                    id="signup-motto"
                    type="text"
                    maxLength={90}
                    value={motto}
                    onFocus={() => setIsFlipped(true)}
                    onBlur={() => setIsFlipped(false)}
                    onChange={(e) => setMotto(e.target.value)}
                    placeholder="e.g., Every Sunday dinner starts with a story."
                    className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5 auth-panel-enter">
                <div>
                  <h1 className="font-serif text-3xl text-espresso font-medium">
                    Protect your archive
                  </h1>
                  <p className="text-sm text-umber mt-1.5">
                    Set a strong password so only your family circle can sign in.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <label htmlFor="signup-password" className="block text-sm font-medium text-espresso">
                      Password
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleGeneratePassword}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sienna hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Generate strong
                      </button>
                      {password && (
                        <button
                          type="button"
                          onClick={handleCopyPassword}
                          className="inline-flex items-center gap-1 text-xs text-umber hover:text-espresso cursor-pointer whitespace-nowrap"
                        >
                          {copiedPw ? <Check className="w-3.5 h-3.5 text-[#4E6B47]" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedPw ? 'Copied' : 'Copy'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onKeyUp={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError('');
                      }}
                      placeholder="Create a password"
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

                  {/* Waveform Strength Meter */}
                  <div className="mt-3 flex items-center justify-between gap-4">
                    <SoundwaveSignature
                      active={password.length > 0}
                      intensity={Math.max(0.25, pwStats.score / 4)}
                      label={`Strength: ${pwStats.label}`}
                    />
                    <span className="text-xs text-taupe tabular-nums">{pwStats.score}/4 checks</span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-y-1.5 gap-x-4 text-xs">
                    {pwStats.checks.map((c) => (
                      <span
                        key={c.id}
                        className={`inline-flex items-center gap-1.5 ${
                          c.ok ? 'text-[#4E6B47]' : 'text-taupe'
                        }`}
                      >
                        <Check className={`w-3.5 h-3.5 ${c.ok ? 'opacity-100' : 'opacity-30'}`} />
                        {c.label}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <label htmlFor="signup-confirm" className="block text-sm font-medium text-espresso">
                      Confirm Password
                    </label>
                    {confirmPassword && (
                      <span
                        className={`inline-flex items-center gap-1 text-xs ${
                          confirmPassword === password ? 'text-[#4E6B47]' : 'text-[#9E3524]'
                        }`}
                      >
                        {confirmPassword === password ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Passwords match
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-3.5 h-3.5" /> Not matching
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <input
                    id="signup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="Re-enter your password"
                    className={`w-full px-4 py-2.5 rounded-xl bg-cream border text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none ${
                      confirmPassword && confirmPassword !== password
                        ? 'border-[#B84A39]'
                        : 'border-sand-strong'
                    }`}
                  />
                </div>

                <label className="inline-flex items-start gap-2.5 text-xs text-umber cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      setError('');
                    }}
                    className="mt-0.5 rounded border-sand-strong accent-[#C46838] h-4 w-4 cursor-pointer shrink-0"
                  />
                  <span>
                    I understand my family space is private to my account.
                  </span>
                </label>
              </div>
            )}

            {errorBanner}

            <div className="flex items-center justify-between gap-3 pt-2">
              {step > 1 ? (
                <Button
                  type="button"
                  variant="subtle"
                  size="lg"
                  onClick={() => {
                    setError('');
                    setStep((s) => s - 1);
                  }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>
              ) : (
                <span className="text-xs text-taupe hidden sm:inline">Step 1 of 3</span>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting}
                className={step === 1 ? 'w-full sm:w-auto sm:min-w-[180px]' : 'flex-1 sm:flex-none sm:min-w-[200px]'}
              >
                {submitting ? (
                  'Creating account...'
                ) : step < 3 ? (
                  <>
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Create Account
                    <Check className="w-4 h-4" />
                  </>
                )}
              </Button>
            </div>
          </form>

          <p className="pt-5 border-t border-sand-border/80 text-sm text-taupe">
            Already have a family space?{' '}
            <Link to="/login" className="text-sienna font-medium hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  );
}

export default Signup;
