import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import { Button } from '../Button';
import { SARVAM_LANGUAGES } from '../../utils/sarvamHelpers';
import { RELATIONSHIP_OPTIONS } from './familyTreeUtils';

const GENERATION_PRESETS = [
  'Great-Grandparents',
  'Grandparents',
  'Parents',
  'Younger Generation',
  'Children & Grandchildren',
];

export function AddEditMemberModal({
  open,
  mode = 'add',
  initialMember = null,
  presetGeneration = '',
  existingMembers = [],
  onClose,
  onSave,
}) {
  const fileRef = useRef(null);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [generation, setGeneration] = useState('Parents');
  const [generationLevel, setGenerationLevel] = useState('');
  const [role, setRole] = useState('Contributor');
  const [gender, setGender] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [city, setCity] = useState('');
  const [location, setLocation] = useState('');
  const [language, setLanguage] = useState('Hindi');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [bio, setBio] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [linkMemberId, setLinkMemberId] = useState('');
  const [linkType, setLinkType] = useState('child');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSaving(false);
    setPhotoFile(null);

    if (mode === 'edit' && initialMember) {
      setName(initialMember.name || '');
      setRelation(initialMember.relation || '');
      setGeneration(initialMember.generation || 'Parents');
      setGenerationLevel(initialMember.generationLevel ? String(initialMember.generationLevel) : '');
      setRole(initialMember.role || 'Contributor');
      setGender(initialMember.gender || '');
      setBirthDate(initialMember.birthDate || '');
      setBirthYear(initialMember.birthYear ? String(initialMember.birthYear) : '');
      setDeathDate(initialMember.deathDate || '');
      setCity(initialMember.city || '');
      setLocation(initialMember.location || '');
      setLanguage(initialMember.language || 'Hindi');
      setPhone(initialMember.phone || '');
      setEmail(initialMember.email || '');
      setBio(initialMember.bio || '');
      setPhotoPreview(initialMember.avatarUrl || '');
      setLinkMemberId('');
      setLinkType('child');
    } else {
      setName('');
      setRelation('');
      setGeneration(
        presetGeneration && GENERATION_PRESETS.includes(presetGeneration)
          ? presetGeneration
          : 'Parents'
      );
      setGenerationLevel('');
      setRole('Contributor');
      setGender('');
      setBirthDate('');
      setBirthYear('');
      setDeathDate('');
      setCity('');
      setLocation('');
      setLanguage('Hindi');
      setPhone('');
      setEmail('');
      setBio('');
      setPhotoPreview('');
      setLinkMemberId('');
      setLinkType('child');
    }
  }, [open, mode, initialMember, presetGeneration]);

  if (!open) return null;

  const handlePhotoPick = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Profile photograph must be smaller than 10 MB.');
      return;
    }
    setError('');
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter the family member’s full name.');
      return;
    }
    if (birthDate && deathDate && deathDate < birthDate) {
      setError('Date of death cannot be earlier than date of birth.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      const parsedYear =
        (birthDate ? parseInt(birthDate.slice(0, 4), 10) : parseInt(birthYear, 10)) || null;
      const parsedGenLevel = generationLevel ? Math.max(1, parseInt(generationLevel, 10)) : null;

      await onSave?.({
        mode,
        memberId: initialMember?.id || null,
        data: {
          name: name.trim(),
          relation: relation.trim() || 'Family Relative',
          generation,
          generationLevel: Number.isNaN(parsedGenLevel) ? null : parsedGenLevel,
          role,
          gender: gender || '',
          birthDate: birthDate || '',
          birthYear: parsedYear,
          deathDate: deathDate || '',
          city: city.trim(),
          location: location.trim() || city.trim(),
          language,
          phone: phone.trim(),
          email: email.trim(),
          bio: bio.trim(),
          avatarUrl: photoFile ? photoPreview : photoPreview,
        },
        photoFile,
        relationshipLink:
          mode === 'add' && linkMemberId
            ? { relatedMemberId: linkMemberId, type: linkType }
            : null,
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Could not save family member. Please check your details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-plum-ink/40 backdrop-blur-[2px]">
      <div className="w-full max-w-xl rounded-3xl bg-ivory border border-beige-border p-6 sm:p-8 relative max-h-[92vh] overflow-y-auto shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-5 right-5 p-2 rounded-xl text-taupe hover:text-plum-ink hover:bg-beige cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 className="font-serif text-2xl text-plum-ink font-medium">
          {mode === 'edit' ? 'Edit Family Member' : 'Add Family Member'}
        </h2>
        <p className="text-sm text-umber mt-1 mb-5">
          {mode === 'edit'
            ? 'Update profile details, dates, biography, or portrait photograph.'
            : 'Record personal details, a portrait photo, and how they connect in your family tree.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Portrait upload */}
          <div className="flex items-center gap-4 p-3 rounded-2xl bg-warm-white border border-beige-border">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handlePhotoPick(e.target.files?.[0])}
            />
            {photoPreview ? (
              <img
                src={photoPreview}
                alt="Profile preview"
                className="h-16 w-16 rounded-full object-cover border-2 border-lavender-border shrink-0"
              />
            ) : (
              <div className="h-16 w-16 rounded-full bg-lavender-soft border border-dashed border-lavender/50 flex items-center justify-center text-lavender shrink-0">
                <Upload className="w-5 h-5" />
              </div>
            )}
            <div className="space-y-1 min-w-0">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="text-xs font-semibold text-lavender hover:text-lavender-hover hover:underline cursor-pointer"
              >
                {photoPreview ? 'Change profile photo' : 'Upload profile photo (optional)'}
              </button>
              <p className="text-[11px] text-taupe">
                JPG, PNG, or WebP up to 10 MB — saved safely in your family archive
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="ft-name" className="block text-xs font-medium text-plum-ink mb-1">
                Full Name *
              </label>
              <input
                id="ft-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Kamla Devi"
                className="w-full px-3.5 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ft-rel" className="block text-xs font-medium text-plum-ink mb-1">
                Relationship Label
              </label>
              <input
                id="ft-rel"
                type="text"
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
                placeholder="e.g., Grandmother (Dadi), Uncle"
                className="w-full px-3.5 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ft-gender" className="block text-xs font-medium text-plum-ink mb-1">
                Gender (optional)
              </label>
              <select
                id="ft-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              >
                <option value="">Prefer not to say</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="ft-gen" className="block text-xs font-medium text-plum-ink mb-1">
                Generation Group
              </label>
              <select
                id="ft-gen"
                value={generation}
                onChange={(e) => setGeneration(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              >
                {GENERATION_PRESETS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ft-gen-lvl" className="block text-xs font-medium text-plum-ink mb-1">
                Gen # Override
              </label>
              <input
                id="ft-gen-lvl"
                type="number"
                min="1"
                max="50"
                value={generationLevel}
                onChange={(e) => setGenerationLevel(e.target.value)}
                placeholder="Auto"
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink tabular-nums focus:border-lavender outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ft-bdate" className="block text-xs font-medium text-plum-ink mb-1">
                Date of Birth
              </label>
              <input
                id="ft-bdate"
                type="date"
                value={birthDate}
                onChange={(e) => {
                  setBirthDate(e.target.value);
                  if (e.target.value) setBirthYear(e.target.value.slice(0, 4));
                }}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink tabular-nums focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ft-byear" className="block text-xs font-medium text-plum-ink mb-1">
                Or Birth Year
              </label>
              <input
                id="ft-byear"
                type="number"
                min="1700"
                max="2100"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder="e.g., 1952"
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink tabular-nums focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ft-ddate" className="block text-xs font-medium text-plum-ink mb-1">
                Date of Death (opt.)
              </label>
              <input
                id="ft-ddate"
                type="date"
                value={deathDate}
                onChange={(e) => setDeathDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink tabular-nums focus:border-lavender outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ft-city" className="block text-xs font-medium text-plum-ink mb-1">
                City
              </label>
              <input
                id="ft-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Jaipur"
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ft-loc" className="block text-xs font-medium text-plum-ink mb-1">
                Full Location
              </label>
              <input
                id="ft-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Jaipur, Rajasthan"
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ft-lang" className="block text-xs font-medium text-plum-ink mb-1">
                Language
              </label>
              <select
                id="ft-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              >
                {SARVAM_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.label}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ft-role" className="block text-xs font-medium text-plum-ink mb-1">
                Archive Role
              </label>
              <select
                id="ft-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              >
                <option value="Storyteller">Storyteller</option>
                <option value="Contributor">Contributor</option>
                <option value="Listener">Listener</option>
              </select>
            </div>
            <div>
              <label htmlFor="ft-phone" className="block text-xs font-medium text-plum-ink mb-1">
                Phone (optional)
              </label>
              <input
                id="ft-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 …"
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ft-email" className="block text-xs font-medium text-plum-ink mb-1">
                Email (optional)
              </label>
              <input
                id="ft-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
          </div>

          {mode === 'add' && existingMembers.length > 0 && (
            <div className="rounded-2xl bg-lavender-soft/60 border border-lavender-border p-3.5 space-y-2">
              <p className="text-xs font-medium text-plum-ink">
                Relationship to Existing Family Member (optional)
              </p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <select
                  value={linkType}
                  onChange={(e) => setLinkType(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-warm-white border border-lavender-border text-xs text-plum-ink outline-none"
                >
                  {RELATIONSHIP_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  value={linkMemberId}
                  onChange={(e) => setLinkMemberId(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-warm-white border border-lavender-border text-xs text-plum-ink outline-none"
                >
                  <option value="">Choose relative…</option>
                  {existingMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="ft-bio" className="block text-xs font-medium text-plum-ink mb-1">
              Short Biography
            </label>
            <textarea
              id="ft-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Where they grew up, milestones, personality, or favorite traditions…"
              className="w-full px-3.5 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none resize-none"
            />
          </div>

          {error && (
            <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2">
              {error}
            </p>
          )}

          <div className="pt-2 flex justify-end gap-2.5">
            <Button variant="subtle" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={saving}
              className="!bg-lavender hover:!bg-lavender-hover"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'edit' ? 'Save Changes' : 'Save to Family Tree'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddEditMemberModal;
