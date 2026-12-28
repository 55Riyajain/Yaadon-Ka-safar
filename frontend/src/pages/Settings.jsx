import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, RotateCcw } from 'lucide-react';
import { Button } from '../components/Button';

export function Settings({
  user,
  activeSpace,
  onUpdateUser,
  onUpdateSpace,
  onResetData,
  onShowToast,
}) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(user);
  const [space, setSpace] = useState(activeSpace);

  useEffect(() => setProfile(user), [user]);
  useEffect(() => setSpace(activeSpace), [activeSpace]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    onUpdateUser(profile);
  };

  const handleSaveSpace = (e) => {
    e.preventDefault();
    onUpdateSpace(space);
  };

  const initials = (profile?.name || 'YF')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'YF';

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
          Profile & Settings
        </h1>
        <p className="text-sm sm:text-base text-umber mt-1.5">
          Update your personal details, recording language preferences, and family space settings.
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
              {profile?.name || 'Your Profile'}
            </h2>
            <p className="text-xs text-taupe mt-0.5">
              {profile?.email || 'Not signed in yet'}
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="s-name" className="block text-sm font-medium text-espresso mb-1.5">
              Full Name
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
              Relation in Family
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
              City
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
              Preferred Language
            </label>
            <select
              id="s-lang"
              value={profile.language}
              onChange={(e) => setProfile({ ...profile, language: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            >
              <option value="English & Hindi">English & Hindi</option>
              <option value="Hindi">Hindi</option>
              <option value="English">English</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="s-bio" className="block text-sm font-medium text-espresso mb-1.5">
            About You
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
              title: 'Open transcript notes after recording',
              desc: 'Prepare the story box automatically when you stop recording.',
            },
            {
              key: 'weeklyReminder',
              title: 'Weekly family story reminder',
              desc: 'Gentle Sunday prompt ideas to ask parents and grandparents.',
            },
            {
              key: 'preserveAudioQuality',
              title: 'Keep high voice quality',
              desc: 'Prioritize clear warmth when recording audio.',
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
            Save Profile
          </Button>
        </div>
      </form>

      {/* Active Space Settings */}
      {space ? (
        <form onSubmit={handleSaveSpace} className="card-heirloom rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="font-serif text-xl text-espresso font-medium">Family Space Settings</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sp-name" className="block text-sm font-medium text-espresso mb-1.5">
                Space Name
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
                Privacy Default
              </label>
              <select
                id="sp-privacy"
                value={space.privacy || 'Private Family Circle'}
                onChange={(e) => setSpace({ ...space, privacy: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              >
                <option value="Private Family Circle">Private Family Circle</option>
                <option value="Invite with Link">Invite with Link</option>
                <option value="Read-Only Archive">Read-Only Archive</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="subtle" size="md">
              Update Space
            </Button>
          </div>
        </form>
      ) : (
        <div className="card-heirloom rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl text-espresso font-medium">Family Space Settings</h2>
            <p className="text-xs text-taupe mt-1">
              No active family space yet. Create one to manage privacy and space details.
            </p>
          </div>
          <Button to="/create-space" variant="subtle" size="md">
            Create Family Space
          </Button>
        </div>
      )}

      {/* Local Data & Session */}
      <div className="card-heirloom rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg text-espresso font-medium">Local Data & Session</h2>
          <p className="text-xs text-taupe mt-1">
            Clear browser-cached data before connecting to your backend.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="subtle" size="sm" onClick={onResetData}>
            <RotateCcw className="w-3.5 h-3.5" />
            Clear Local Data
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              onShowToast?.('Signed out');
              navigate('/');
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}

export default Settings;
