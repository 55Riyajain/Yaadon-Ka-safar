import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, FolderHeart, Lock, Users } from 'lucide-react';
import { Button } from '../components/Button';
import { SaveDeleteBar } from '../components/SaveDeleteBar';
import { useLanguage } from '../i18n/LanguageContext';
import { FAMILY_IMAGES } from '../data/familyMembers';

const SPACE_DRAFT_KEY = 'yaadon_space_draft_v1';

function loadSpaceDraft() {
  try {
    const raw = localStorage.getItem(SPACE_DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function CreateFamilySpace({
  spaces,
  activeSpaceId,
  onCreateSpace,
  onSelectSpace,
  onShowToast,
}) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const initialDraft = loadSpaceDraft();
  const [draftSaved, setDraftSaved] = useState(Boolean(initialDraft));
  const [name, setName] = useState(initialDraft?.name || '');
  const [tagline, setTagline] = useState(initialDraft?.tagline || '');
  const [roots, setRoots] = useState(initialDraft?.roots || '');
  const [foundedYear, setFoundedYear] = useState(initialDraft?.foundedYear || '1960');
  const [privacy, setPrivacy] = useState(initialDraft?.privacy || 'Private Family Circle');
  const [description, setDescription] = useState(initialDraft?.description || '');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        SPACE_DRAFT_KEY,
        JSON.stringify({ name, tagline, roots, foundedYear, privacy, description })
      );
      setDraftSaved(true);
      onShowToast?.(t('common.savedNotice'));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleClearDraft = () => {
    setName('');
    setTagline('');
    setRoots('');
    setFoundedYear('1960');
    setPrivacy('Private Family Circle');
    setDescription('');
    setError('');
    setDraftSaved(false);
    try {
      localStorage.removeItem(SPACE_DRAFT_KEY);
    } catch {
      // Ignore storage quota errors
    }
    onShowToast?.(t('common.delete'));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (name.trim().length < 3) {
      setError('Please enter a family space name (at least 3 characters).');
      return;
    }
    setError('');
    setIsSaving(true);
    try {
      const result = await onCreateSpace({
        name: name.trim(),
        tagline: tagline.trim() || 'Stories, voices, and photographs kept together',
        roots: roots.trim() || 'India',
        foundedYear: parseInt(foundedYear, 10) || 1960,
        privacy,
        description:
          description.trim() ||
          'A warm private archive for grandparents’ voices, handwritten recipes, and family milestones.',
      });
      if (result?.ok === false) {
        setError(result.error || 'Could not save the family space. Please try again.');
        return;
      }
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Could not save the family space. Please try again.'
      );
      return;
    } finally {
      setIsSaving(false);
    }
    try {
      localStorage.removeItem(SPACE_DRAFT_KEY);
    } catch {
      // Ignore storage quota errors
    }
    navigate('/dashboard');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
          Create Family Space
        </h1>
        <p className="text-sm sm:text-base text-umber mt-2 max-w-2xl">
          Set up a private archive for your paternal home, maternal grandparents, or a special family reunion.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-7 card-heirloom rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <label htmlFor="space-name" className="block text-sm font-medium text-espresso mb-1.5">
              Family Space Name
            </label>
            <input
              id="space-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Our Family Archive"
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
            />
          </div>

          <div>
            <label htmlFor="space-tagline" className="block text-sm font-medium text-espresso mb-1.5">
              Short Tagline
            </label>
            <input
              id="space-tagline"
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g., Summers in Shimla, chai in Delhi"
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="space-roots" className="block text-sm font-medium text-espresso mb-1.5">
                Family Roots / City
              </label>
              <input
                id="space-roots"
                type="text"
                value={roots}
                onChange={(e) => setRoots(e.target.value)}
                placeholder="e.g., Varanasi, Uttar Pradesh"
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
              />
            </div>

            <div>
              <label htmlFor="space-year" className="block text-sm font-medium text-espresso mb-1.5">
                Earliest Memory Year
              </label>
              <input
                id="space-year"
                type="number"
                min={1850}
                max={2026}
                value={foundedYear}
                onChange={(e) => setFoundedYear(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso tabular-nums focus:border-sienna outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-espresso mb-2">Privacy</span>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {[
                { value: 'Private Family Circle', icon: Lock, label: 'Private Circle' },
                { value: 'Invite with Link', icon: Users, label: 'Invite Link' },
                { value: 'Read-Only Archive', icon: FolderHeart, label: 'Read-Only Share' },
              ].map(({ value, icon: Icon, label }) => {
                const selected = privacy === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPrivacy(value)}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-apricot border-sienna text-espresso'
                        : 'bg-cream border-sand-border text-umber hover:border-sand-strong'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="space-desc" className="block text-sm font-medium text-espresso mb-1.5">
              About This Space
            </label>
            <textarea
              id="space-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write a warm note welcoming relatives to add voices and stories."
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none resize-none"
            />
          </div>

          {error && (
            <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" variant="secondary" size="md" disabled={isSaving}>
              {isSaving ? 'Creating...' : 'Create & Open Space'}
            </Button>
            <SaveDeleteBar
              saved={draftSaved}
              onSave={handleSaveDraft}
              onDelete={handleClearDraft}
              saveLabel={t('common.save')}
              savedLabel={t('common.saved')}
              deleteLabel={t('common.delete')}
            />
          </div>
        </form>

        <div className="lg:col-span-5 space-y-6">
          <div className="card-heirloom rounded-2xl overflow-hidden">
            <img
              src={FAMILY_IMAGES.vintageCourtyard}
              alt="Heritage Indian courtyard preview"
              referrerPolicy="no-referrer"
              className="aspect-[16/9] w-full object-cover bg-parchment"
            />
            <div className="p-5">
              <p className="text-xs text-taupe tabular-nums mb-1">
                Est. {foundedYear || '1960'} · {roots || 'Hometown'} · {privacy}
              </p>
              <h2 className="font-serif text-xl text-espresso">
                {name.trim() || 'Your Family Archive Name'}
              </h2>
              <p className="text-sm text-sienna mt-0.5">
                {tagline.trim() || 'Stories, voices, and photographs kept together'}
              </p>
              <p className="text-sm text-umber/85 mt-3 leading-relaxed">
                {description.trim() ||
                  'A warm private archive for grandparents’ voices, handwritten recipes, and family milestones.'}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-serif text-lg text-espresso">Existing Spaces</h3>
            {spaces.length === 0 ? (
              <div className="p-4 rounded-xl bg-warm-white border border-sand-border text-sm text-taupe">
                No family spaces yet. Create your first one on the left.
              </div>
            ) : (
              spaces.map((sp) => {
                const isActive = sp.id === activeSpaceId;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      onSelectSpace(sp.id);
                      navigate('/dashboard');
                    }}
                    className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      isActive
                        ? 'bg-apricot/70 border-sienna/60'
                        : 'bg-warm-white border-sand-border hover:border-sand-strong'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-espresso truncate">{sp.name}</p>
                      <p className="text-xs text-taupe mt-0.5 truncate tabular-nums">
                        {sp.roots} · Since {sp.foundedYear}
                      </p>
                    </div>
                    {isActive && (
                      <span className="h-6 w-6 rounded-full bg-sienna text-warm-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CreateFamilySpace;
