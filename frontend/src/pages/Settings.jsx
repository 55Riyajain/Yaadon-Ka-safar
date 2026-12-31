import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../components/Button';
import { useLanguage } from '../i18n/LanguageContext';
import {
  clearAccessToken,
  hasAccessToken,
  sarvamApi,
  setAccessToken,
} from '../services/sarvamApi';

export function Settings({
  user,
  activeSpace,
  onUpdateUser,
  onUpdateSpace,
  onLoadDemoData,
  onResetData,
  onShowToast,
  onSignOut,
}) {
  const navigate = useNavigate();
  const { t, languages, currentLanguage, setLangFromProfile } = useLanguage();
  const [profile, setProfile] = useState(user);
  const [space, setSpace] = useState(activeSpace);

  // Backend JWT & Sarvam AI suite controls; the access token is kept in sessionStorage, not localStorage.
  const [backendEmail, setBackendEmail] = useState(user?.email || '');
  const [backendPassword, setBackendPassword] = useState('');
  const [backendConnected, setBackendConnected] = useState(hasAccessToken());
  const [backendBusy, setBackendBusy] = useState(false);
  const [backendError, setBackendError] = useState('');
  const [capabilities, setCapabilities] = useState(null);
  const [models, setModels] = useState(null);
  const [usage, setUsage] = useState(null);
  const [consents, setConsents] = useState(null);
  const [confirmClearData, setConfirmClearData] = useState(false);

  useEffect(() => setProfile(user), [user]);
  useEffect(() => setSpace(activeSpace), [activeSpace]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const fullName = (profile.name || '').trim();
    if (fullName.length < 2) {
      onShowToast?.('Please enter a name with at least 2 characters.');
      return;
    }

    let nextProfile = { ...profile, name: fullName };
    if (hasAccessToken()) {
      const languageCode =
        languages.find((language) => language.profileValue === profile.language)?.code || 'en';
      const preferredLanguage = languageCode === 'or' ? 'od-IN' : `${languageCode}-IN`;
      const result = await sarvamApi.updateProfile({
        full_name: fullName,
        preferred_language: preferredLanguage,
      });
      if (!result.ok || !result.data) {
        onShowToast?.(result.error || 'Could not save your profile right now.');
        return;
      }
      nextProfile = {
        ...nextProfile,
        name: result.data.full_name,
        email: result.data.email,
      };
    }

    setLangFromProfile(profile.language);
    onUpdateUser(nextProfile);
  };

  const handleSaveSpace = (e) => {
    e.preventDefault();
    onUpdateSpace(space);
  };

  const loadSarvamOverview = async () => {
    setBackendBusy(true);
    setBackendError('');
    const [capRes, usageRes, consRes] = await Promise.all([
      sarvamApi.capabilities(),
      sarvamApi.usage(10),
      sarvamApi.listConsents(),
    ]);
    setBackendBusy(false);
    if (!capRes.ok) {
      setBackendError(capRes.error || 'Could not load account status right now.');
      return;
    }
    setCapabilities(capRes.data);
    if (usageRes.ok) setUsage(usageRes.data);
    if (consRes.ok && Array.isArray(consRes.data)) setConsents(consRes.data);
  };

  const handleBackendConnect = async (e) => {
    e.preventDefault();
    if (!backendEmail.trim() || !backendPassword) {
      setBackendError('Enter your email and password.');
      return;
    }
    setBackendBusy(true);
    setBackendError('');
    const res = await sarvamApi.login(backendEmail.trim(), backendPassword);
    setBackendBusy(false);
    if (!res.ok || !res.data?.access_token) {
      setBackendError(res.error || 'Could not sign in right now. Please try again.');
      return;
    }
    setAccessToken(res.data.access_token);
    setBackendPassword('');
    setBackendConnected(true);
    onShowToast?.('Account connected');
    await loadSarvamOverview();
  };

  const handleLoadModels = async () => {
    setBackendBusy(true);
    setBackendError('');
    const res = await sarvamApi.listModels();
    setBackendBusy(false);
    if (!res.ok) {
      setBackendError(res.error || 'Could not load available models right now.');
      return;
    }
    const items = Array.isArray(res.data?.data)
      ? res.data.data
      : Array.isArray(res.data?.models)
        ? res.data.models
        : Array.isArray(res.data)
          ? res.data
          : [];
    setModels(items);
  };

  const handleRevokeConsent = async (consentId) => {
    const res = await sarvamApi.revokeConsent(consentId);
    if (!res.ok) {
      setBackendError(res.error || 'Could not revoke consent record.');
      return;
    }
    setConsents((prev) =>
      Array.isArray(prev)
        ? prev.map((c) => (c.id === consentId ? { ...c, granted: false } : c))
        : prev
    );
    onShowToast?.('Consent record revoked');
  };

  const handleDownloadCoworkSchema = async () => {
    const res = await sarvamApi.coworkSchema();
    if (!res.ok || !res.data) {
      setBackendError(res.error || 'Archive export is unavailable right now.');
      return;
    }
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yaadon-ka-safar-cowork-connector.json';
    a.click();
    URL.revokeObjectURL(url);
    onShowToast?.('Downloaded archive schema');
  };

  const initials = (profile?.name || 'YF')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'YF';

  const capabilityRows = capabilities ? Object.entries(capabilities) : [];

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
          {t('settings.title')}
        </h1>
        <p className="text-sm sm:text-base text-umber mt-1.5">
          {t('settings.subtitle')}
        </p>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSaveProfile} className="card-heirloom rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-4 pb-5 border-b border-sand-border/80">
          <div className="h-14 w-14 rounded-full bg-apricot-deep text-chestnut font-serif text-xl font-medium flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div>
            <h2 className="font-serif text-xl text-espresso font-medium">
              {profile?.name || t('settings.yourProfile')}
            </h2>
            <p className="text-xs text-taupe mt-0.5">
              {profile?.email || t('settings.notSignedIn')}
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="s-name" className="block text-sm font-medium text-espresso mb-1.5">
              {t('settings.fullName')}
            </label>
            <input
              id="s-name"
              type="text"
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            />
          </div>
          <div>
            <label htmlFor="s-rel" className="block text-sm font-medium text-espresso mb-1.5">
              {t('settings.relation')}
            </label>
            <input
              id="s-rel"
              type="text"
              value={profile.relation}
              onChange={(e) => setProfile({ ...profile, relation: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="s-loc" className="block text-sm font-medium text-espresso mb-1.5">
              {t('settings.city')}
            </label>
            <input
              id="s-loc"
              type="text"
              value={profile.location}
              onChange={(e) => setProfile({ ...profile, location: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            />
          </div>
          <div>
            <label htmlFor="s-lang" className="block text-sm font-medium text-espresso mb-1.5">
              {t('settings.preferredLanguage')}
            </label>
            <select
              id="s-lang"
              value={
                languages.some((item) => item.profileValue === profile.language)
                  ? profile.language
                  : currentLanguage.profileValue
              }
              onChange={(e) => {
                const nextLang = e.target.value;
                setProfile({ ...profile, language: nextLang });
                setLangFromProfile(nextLang);
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            >
              {languages.map((item) => (
                <option key={item.code} value={item.profileValue}>
                  {item.nativeLabel}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-taupe leading-snug">
              {t('settings.activeLanguageHint', { lang: currentLanguage.nativeLabel })}
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="s-bio" className="block text-sm font-medium text-espresso mb-1.5">
            {t('settings.aboutYou')}
          </label>
          <textarea
            id="s-bio"
            rows={2}
            value={profile.bio}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none resize-none"
          />
        </div>

        <div className="pt-3 border-t border-sand-border/80 space-y-3">
          {[
            {
              key: 'autoTranscriptDraft',
              title: t('settings.toggleTranscript'),
              desc: t('settings.toggleTranscriptDesc'),
            },
            {
              key: 'weeklyReminder',
              title: t('settings.toggleReminder'),
              desc: t('settings.toggleReminderDesc'),
            },
            {
              key: 'preserveAudioQuality',
              title: t('settings.toggleAudio'),
              desc: t('settings.toggleAudioDesc'),
            },
          ].map(({ key, title, desc }) => {
            const on = Boolean(profile[key]);
            return (
              <div key={key} className="flex items-center justify-between gap-4 py-1">
                <div>
                  <p className="text-sm font-medium text-espresso">{title}</p>
                  <p className="text-xs text-taupe">{desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => setProfile({ ...profile, [key]: !on })}
                  className={`relative h-6 w-11 rounded-full transition-colors shrink-0 cursor-pointer ${
                    on ? 'bg-sienna' : 'bg-sand-strong'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-warm-white shadow-xs transition-transform ${
                      on ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" variant="secondary" size="md">
            {t('settings.saveProfile')}
          </Button>
        </div>
      </form>

      {/* Active Space Settings */}
      {space ? (
        <form onSubmit={handleSaveSpace} className="card-heirloom rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="font-serif text-xl text-espresso font-medium">{t('settings.spaceSettings')}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sp-name" className="block text-sm font-medium text-espresso mb-1.5">
                {t('settings.spaceName')}
              </label>
              <input
                id="sp-name"
                type="text"
                value={space.name || ''}
                onChange={(e) => setSpace({ ...space, name: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              />
            </div>
            <div>
              <label htmlFor="sp-privacy" className="block text-sm font-medium text-espresso mb-1.5">
                {t('settings.privacyDefault')}
              </label>
              <select
                id="sp-privacy"
                value={space.privacy || 'Private Family Circle'}
                onChange={(e) => setSpace({ ...space, privacy: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              >
                <option value="Private Family Circle">{t('settings.privacyPrivate')}</option>
                <option value="Invite with Link">{t('settings.privacyInvite')}</option>
                <option value="Read-Only Archive">{t('settings.privacyReadOnly')}</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="subtle" size="md">
              {t('settings.updateSpace')}
            </Button>
          </div>
        </form>
      ) : (
        <div className="card-heirloom rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl text-espresso font-medium">{t('settings.spaceSettings')}</h2>
            <p className="text-xs text-taupe mt-1">{t('settings.noSpaceDesc')}</p>
          </div>
          <Button to="/create-space" variant="subtle" size="md">
            {t('settings.createSpace')}
          </Button>
        </div>
      )}

      {/* Backend Session & Unified Sarvam AI Suite */}
      <section className="card-heirloom rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl text-espresso font-medium flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sienna" />
              {t('settings.cloudSyncTitle')}
            </h2>
            <p className="text-xs text-taupe mt-1 max-w-xl leading-relaxed">
              {t('settings.cloudSyncDesc')}
            </p>
          </div>
          {backendConnected && (
            <div className="flex items-center gap-2">
              <Button variant="subtle" size="sm" onClick={loadSarvamOverview} disabled={backendBusy}>
                <RefreshCw className={`w-3.5 h-3.5 ${backendBusy ? 'animate-spin' : ''}`} />
                {t('settings.refreshStatus')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  clearAccessToken();
                  setBackendConnected(false);
                  setCapabilities(null);
                  setModels(null);
                  setUsage(null);
                  setConsents(null);
                  onShowToast?.(t('settings.disconnect'));
                }}
              >
                {t('settings.disconnect')}
              </Button>
            </div>
          )}
        </div>

        {!backendConnected ? (
          <form onSubmit={handleBackendConnect} className="grid sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label htmlFor="be-email" className="block text-xs font-medium text-espresso mb-1">
                {t('settings.accountEmail')}
              </label>
              <input
                id="be-email"
                type="email"
                value={backendEmail}
                onChange={(e) => setBackendEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso outline-none focus:border-sienna"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="be-pass" className="block text-xs font-medium text-espresso mb-1">
                {t('settings.passwordLabel')}
              </label>
              <input
                id="be-pass"
                type="password"
                value={backendPassword}
                onChange={(e) => setBackendPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso outline-none focus:border-sienna"
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" variant="secondary" size="md" className="w-full" disabled={backendBusy}>
                {backendBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t('settings.connectBtn')}
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-xs text-[#3F5C38] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            {t('settings.accountConnected')}
          </p>
        )}

        {backendError && (
          <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
            {backendError}
          </p>
        )}

        {capabilityRows.length > 0 && (
          <div className="pt-3 border-t border-sand-border space-y-2.5">
            <h3 className="text-xs font-medium text-espresso">{t('settings.connectedCapabilities')}</h3>
            <div className="divide-y divide-sand-border/70 border border-sand-border rounded-xl bg-cream/60">
              {capabilityRows.map(([key, info]) => (
                <div key={key} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-medium text-espresso">{info.label}</span>
                    <span className="text-taupe"> · {info.role}</span>
                  </div>
                  <span className="font-medium text-umber whitespace-nowrap">
                    {info.status === 'operational'
                      ? t('settings.statusReady')
                      : info.status === 'connector_only'
                        ? t('settings.statusSchema')
                        : t('settings.statusUnavailable')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-sand-border flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={handleLoadModels} disabled={backendBusy || !backendConnected}>
            {t('settings.checkModels')}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadCoworkSchema} disabled={!backendConnected}>
            <Download className="w-3.5 h-3.5" />
            {t('settings.exportSchema')}
          </Button>
          {usage && (
            <span className="text-xs text-taupe tabular-nums ml-auto">
              {t('settings.actionsRecorded', { count: usage.total_calls ?? 0 })}
            </span>
          )}
        </div>

        {Array.isArray(models) && models.length > 0 && (
          <div className="rounded-xl bg-parchment/70 border border-sand-border p-3.5 text-xs text-umber">
            <strong className="text-espresso">{t('settings.availableModels')}</strong>{' '}
            {models.map((m) => m.id || m.name || String(m)).join(', ')}
          </div>
        )}

        {Array.isArray(consents) && consents.length > 0 && (
          <div className="pt-3 border-t border-sand-border space-y-2">
            <h3 className="text-xs font-medium text-espresso flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-sienna" />
              {t('settings.recordedConsents')}
            </h3>
            <div className="divide-y divide-sand-border/70 border border-sand-border rounded-xl bg-cream/60">
              {consents.map((c) => (
                <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-medium text-espresso">{c.subject_name}</span>
                    <span className="text-taupe"> · {c.consent_type.replace('_', ' ')}</span>
                  </div>
                  {c.granted ? (
                    <button
                      type="button"
                      onClick={() => handleRevokeConsent(c.id)}
                      className="text-[#9E3524] font-medium hover:underline cursor-pointer"
                    >
                      {t('settings.revoke')}
                    </button>
                  ) : (
                    <span className="text-taupe">{t('settings.revoked')}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Local Data & Session */}
      <div className="card-heirloom rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg text-espresso font-medium">{t('settings.localDataTitle')}</h2>
          <p className="text-xs text-taupe mt-1">{t('settings.localDataDesc')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onLoadDemoData && (
            <Button variant="secondary" size="sm" onClick={onLoadDemoData}>
              <RefreshCw className="w-3.5 h-3.5" />
              {t('settings.loadDemoData')}
            </Button>
          )}
          {confirmClearData ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetData?.();
                  setConfirmClearData(false);
                }}
                className="rounded-lg bg-[#9E3524] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#822B1D] transition-colors cursor-pointer"
              >
                {t('common.confirm')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearData(false)}
                className="rounded-lg border border-sand-border bg-warm-white px-3 py-1.5 text-xs font-medium text-umber hover:text-espresso transition-colors cursor-pointer"
              >
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <Button variant="subtle" size="sm" onClick={() => setConfirmClearData(true)}>
              <RotateCcw className="w-3.5 h-3.5" />
              {t('settings.clearData')}
            </Button>
          )}
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              clearAccessToken();
              if (onSignOut) {
                onSignOut();
              } else {
                onShowToast?.(t('common.signedOut'));
              }
              navigate('/');
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('settings.signOut')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default Settings;
