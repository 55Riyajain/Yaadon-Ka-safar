import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Edit3,
  GitMerge,
  Images,
  Languages,
  Link2,
  Loader2,
  MapPin,
  Mic,
  Phone,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { Button } from '../Button';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';
import { SARVAM_LANGUAGES } from '../../utils/sarvamHelpers';
import {
  buildMemberEvents,
  formatLifespan,
  RELATIONSHIP_OPTIONS,
  REVERSE_REL_LABEL,
  sanitizePhone,
} from './familyTreeUtils';

export function MemberProfileDrawer({
  member,
  members = [],
  relationships = [],
  derivedCousins = [],
  memories = [],
  photos = [],
  onSelectMember,
  onClose,
  onEditMember,
  onDeleteMember,
  onAddRelationship,
  onUpdateRelationship,
  onRemoveRelationship,
  onMemberBioUpdated,
  onShowToast,
}) {
  const [relTargetId, setRelTargetId] = useState('');
  const [relType, setRelType] = useState('parent');
  const [relError, setRelError] = useState('');
  const [editingRelId, setEditingRelId] = useState('');
  const [editingRelType, setEditingRelType] = useState('parent');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Remote hydrated member memories/photos when backend session is active
  const [apiMemories, setApiMemories] = useState(null);
  const [apiPhotos, setApiPhotos] = useState(null);

  // Sarvam AI state
  const [aiLang, setAiLang] = useState('en-IN');
  const [bioText, setBioText] = useState('');
  const [translatedBio, setTranslatedBio] = useState('');
  const [translatedLang, setTranslatedLang] = useState('');
  const [bioLoading, setBioLoading] = useState(false);
  const [transLoading, setTransLoading] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');
  const [aiError, setAiError] = useState('');
  const [explainTargetId, setExplainTargetId] = useState('');
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainResult, setExplainResult] = useState(null);
  const prevAudioUrlRef = useRef('');

  useEffect(() => {
    setRelTargetId('');
    setRelError('');
    setEditingRelId('');
    setConfirmDelete(false);
    setBioText(member?.bio || '');
    setTranslatedBio(member?.latestBiography?.translated_text || '');
    setTranslatedLang(member?.latestBiography?.translated_language || '');
    setAiError('');
    setExplainTargetId('');
    setExplainResult(null);
    if (prevAudioUrlRef.current) {
      URL.revokeObjectURL(prevAudioUrlRef.current);
      prevAudioUrlRef.current = '';
    }
    setAudioUrl('');

    if (member && hasAccessToken() && member._fromApi) {
      let active = true;
      Promise.all([
        sarvamApi.getMemberMemories(member.id),
        sarvamApi.getMemberPhotos(member.id),
      ]).then(([memRes, photoRes]) => {
        if (!active) return;
        setApiMemories(memRes.ok && Array.isArray(memRes.data) ? memRes.data : null);
        setApiPhotos(photoRes.ok && Array.isArray(photoRes.data) ? photoRes.data : null);
      });
      return () => {
        active = false;
      };
    }
    setApiMemories(null);
    setApiPhotos(null);
    return undefined;
  }, [member?.id]);

  useEffect(
    () => () => {
      if (prevAudioUrlRef.current) URL.revokeObjectURL(prevAudioUrlRef.current);
    },
    []
  );

  const memberLinks = useMemo(() => {
    if (!member) return [];
    return relationships
      .filter((r) => r.fromMemberId === member.id || r.toMemberId === member.id)
      .map((r) => {
        const isFrom = r.fromMemberId === member.id;
        const other = members.find((m) => m.id === (isFrom ? r.toMemberId : r.fromMemberId));
        if (!other) return null;
        const opt = RELATIONSHIP_OPTIONS.find((o) => o.value === r.type);
        const label = isFrom
          ? opt?.short || 'Connected to'
          : REVERSE_REL_LABEL[r.type] || 'Connected to';
        return { id: r.id, rawType: r.type, isFrom, label, other, notes: r.notes };
      })
      .filter(Boolean);
  }, [member, relationships, members]);

  const memberCousins = useMemo(() => {
    if (!member) return [];
    return derivedCousins
      .filter((c) => c.memberAId === member.id || c.memberBId === member.id)
      .map((c) => {
        const otherId = c.memberAId === member.id ? c.memberBId : c.memberAId;
        const other = members.find((m) => m.id === otherId);
        return other ? { id: c.id, other } : null;
      })
      .filter(Boolean);
  }, [member, derivedCousins, members]);

  const linkedMemories = useMemo(() => {
    if (!member) return [];
    if (apiMemories) return apiMemories;
    return memories.filter((m) => m.memberId === member.id || m.memberName === member.name);
  }, [member, apiMemories, memories]);

  const linkedPhotos = useMemo(() => {
    if (!member) return [];
    if (apiPhotos) return apiPhotos;
    const nameLower = (member.name || '').toLowerCase();
    return photos.filter(
      (p) =>
        p.memberId === member.id ||
        (p.memberName || '').toLowerCase() === nameLower ||
        (Array.isArray(p.people) && p.people.some((person) => String(person).toLowerCase() === nameLower))
    );
  }, [member, apiPhotos, photos]);

  const events = useMemo(
    () => (member ? buildMemberEvents(member, linkedMemories) : []),
    [member, linkedMemories]
  );

  if (!member) return null;

  const handleLinkSubmit = async (e) => {
    e.preventDefault();
    if (!relTargetId) return;
    setRelError('');
    try {
      await onAddRelationship?.({
        fromMemberId: member.id,
        toMemberId: relTargetId,
        type: relType,
      });
      setRelTargetId('');
    } catch (err) {
      setRelError(err?.message || 'Could not add relationship.');
    }
  };

  const handleSaveRelEdit = async (relId) => {
    setRelError('');
    try {
      await onUpdateRelationship?.(relId, { type: editingRelType });
      setEditingRelId('');
    } catch (err) {
      setRelError(err?.message || 'Could not update relationship.');
    }
  };

  const handleGenerateBio = async () => {
    setAiError('');
    if (!hasAccessToken()) {
      setAiError('Biography drafting is unavailable right now.');
      return;
    }
    setBioLoading(true);
    const res = await sarvamApi.generateMemberBiography(member.id, aiLang, true);
    setBioLoading(false);
    if (!res.ok) {
      setAiError(res.error || 'Could not generate biography right now.');
      return;
    }
    const text = res.data?.biography || '';
    setBioText(text);
    setTranslatedBio('');
    onMemberBioUpdated?.(member.id, text);
    onShowToast?.('Biography generated from verified family records');
  };

  const handleTranslateBio = async () => {
    const source = bioText.trim();
    if (!source) {
      setAiError('Add or generate a biography first before translating.');
      return;
    }
    setAiError('');
    if (!hasAccessToken()) {
      setAiError('Translation is unavailable right now.');
      return;
    }
    setTransLoading(true);
    const res = await sarvamApi.translateText(source, 'auto', aiLang, 'mayura:v1');
    setTransLoading(false);
    if (!res.ok) {
      setAiError(res.error || 'Translation failed.');
      return;
    }
    const output = res.data?.translated_text || res.data?.translation || '';
    setTranslatedBio(output);
    setTranslatedLang(aiLang);
  };

  const handleReadAloud = async () => {
    const spokenText = (translatedBio || bioText || `${member.name}, ${member.relation}.`).trim();
    setAiError('');
    if (!hasAccessToken()) {
      setAiError('Read aloud is unavailable right now.');
      return;
    }
    setAudioLoading(true);
    const res = await sarvamApi.speakText(spokenText.slice(0, 1200), translatedBio ? translatedLang : aiLang);
    setAudioLoading(false);
    if (!res.ok || !res.data) {
      setAiError(res.error || 'Voice playback failed.');
      return;
    }
    if (prevAudioUrlRef.current) URL.revokeObjectURL(prevAudioUrlRef.current);
    const nextUrl = URL.createObjectURL(res.data);
    prevAudioUrlRef.current = nextUrl;
    setAudioUrl(nextUrl);
  };

  const handleExplainRelationship = async () => {
    if (!explainTargetId) return;
    setAiError('');
    setExplainResult(null);
    if (!hasAccessToken()) {
      setAiError('Relationship explanations are unavailable right now.');
      return;
    }
    setExplainLoading(true);
    const res = await sarvamApi.explainFamilyRelationship(member.id, explainTargetId, aiLang);
    setExplainLoading(false);
    if (!res.ok) {
      setAiError(res.error || 'Could not explain this relationship.');
      return;
    }
    setExplainResult(res.data);
  };

  return (
    <div className="rounded-3xl bg-warm-white border border-beige-border p-5 sm:p-7 shadow-[0_8px_32px_-12px_rgba(43,31,22,0.14)] heritage-fade space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {member.avatarUrl ? (
            <img
              src={member.avatarUrl}
              alt={member.name}
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-full object-cover border-2 border-lavender-border shrink-0"
            />
          ) : (
            <div
              className="h-20 w-20 rounded-full flex items-center justify-center font-serif text-2xl font-medium text-plum-ink border-2 border-lavender-border shrink-0"
              style={{ backgroundColor: member.avatarBg || '#F6E5D7' }}
            >
              {member.initials}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="font-serif text-2xl sm:text-3xl text-plum-ink font-medium truncate">
              {member.name}
            </h3>
            <p className="text-sm text-lavender font-medium">{member.relation}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-taupe mt-1 tabular-nums">
              {formatLifespan(member) && <span>{formatLifespan(member)}</span>}
              {member.gender && <span>· {member.gender}</span>}
              {(member.location || member.city) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {member.location || member.city}
                </span>
              )}
              {member.language && <span>· {member.language}</span>}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close member profile"
          className="self-end sm:self-start p-2 rounded-xl text-taupe hover:text-plum-ink hover:bg-beige cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          to={`/record?member=${encodeURIComponent(member.id)}`}
          variant="primary"
          size="sm"
          className="!bg-lavender hover:!bg-lavender-hover"
        >
          <Mic className="w-3.5 h-3.5" />
          Record Memory
        </Button>
        <Button variant="outline" size="sm" onClick={() => onEditMember?.(member)}>
          <Edit3 className="w-3.5 h-3.5" />
          Edit Profile
        </Button>
        {sanitizePhone(member.phone) && (
          <a
            href={`tel:${sanitizePhone(member.phone)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-beige border border-beige-border text-plum-ink hover:bg-linen transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-lavender" />
            Call {member.name.split(' ')[0]}
          </a>
        )}
        <Button
          variant="subtle"
          size="sm"
          onClick={() => setConfirmDelete((v) => !v)}
        >
          <Trash2 className="w-3.5 h-3.5" />
          Remove Member
        </Button>
      </div>

      {confirmDelete && (
        <div className="rounded-2xl bg-[#FBECE9] border border-[#EBC6BF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#6B2B1E] leading-relaxed">
            Remove <strong>{member.name}</strong> from the family tree? Connected memories and
            photographs will be preserved safely and will <strong>not</strong> be deleted.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="subtle" size="sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <button
              type="button"
              onClick={() => {
                onDeleteMember?.(member.id);
                setConfirmDelete(false);
                onClose?.();
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[#9E3524] text-white hover:bg-[#822B1D] cursor-pointer"
            >
              Confirm Remove
            </button>
          </div>
        </div>
      )}

      {/* Biography & Sarvam AI Tools */}
      <div className="rounded-2xl bg-ivory border border-beige-border p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-lavender" />
            Biography & Voice
          </h4>
          <select
            value={aiLang}
            onChange={(e) => setAiLang(e.target.value)}
            aria-label="Language"
            className="px-2.5 py-1.5 rounded-lg bg-warm-white border border-beige-border text-xs text-plum-ink outline-none"
          >
            {SARVAM_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <p className="text-sm text-umber leading-relaxed whitespace-pre-line">
          {bioText || `No biography written for ${member.name} yet. Edit their profile or generate one from verified records from your saved records.`}
        </p>

        {translatedBio && (
          <div className="rounded-xl bg-lavender-soft/60 border border-lavender-border p-3 text-sm text-plum-ink leading-relaxed">
            <p className="text-[11px] font-medium text-lavender mb-1">
              Translation ({translatedLang})
            </p>
            {translatedBio}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleGenerateBio}
            disabled={bioLoading}
          >
            {bioLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Generate Biography (105B)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleTranslateBio}
            disabled={transLoading || !bioText.trim()}
          >
            {transLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
            Translate
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleReadAloud}
            disabled={audioLoading}
          >
            {audioLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
            Read Aloud
          </Button>
        </div>

        {audioUrl && (
          <audio controls src={audioUrl} className="w-full h-9 mt-2" />
        )}

        {aiError && (
          <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3 py-2">
            {aiError}
          </p>
        )}
      </div>

      {/* Relationships + Connected Memories/Photos/Events */}
      <div className="grid lg:grid-cols-2 gap-6 pt-2 border-t border-beige-border">
        {/* Relationship Management */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-lavender" />
            Verified Relationships ({memberLinks.length})
          </h4>

          {memberLinks.length === 0 ? (
            <p className="text-xs text-taupe italic">
              No direct relationships linked yet. Add parents, children, spouse, siblings, or grandparents below.
            </p>
          ) : (
            <ul className="space-y-2">
              {memberLinks.map((link) => (
                <li
                  key={link.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-ivory border border-beige-border text-xs"
                >
                  {editingRelId === link.id ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <select
                        value={editingRelType}
                        onChange={(e) => setEditingRelType(e.target.value)}
                        className="px-2 py-1 rounded-lg bg-warm-white border border-lavender-border text-xs text-plum-ink"
                      >
                        {RELATIONSHIP_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.short}
                          </option>
                        ))}
                      </select>
                      <span className="text-plum-ink font-medium truncate">{link.other.name}</span>
                      <button
                        type="button"
                        onClick={() => handleSaveRelEdit(link.id)}
                        className="px-2 py-1 rounded-lg bg-lavender text-white font-medium cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRelId('')}
                        className="px-2 py-1 text-taupe cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectMember?.(link.other.id)}
                        className="text-left text-plum-ink hover:text-lavender cursor-pointer truncate"
                      >
                        <span className="text-taupe">{link.label}: </span>
                        <span className="font-medium">{link.other.name}</span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRelId(link.id);
                            setEditingRelType(link.rawType);
                          }}
                          aria-label="Edit relationship"
                          className="text-taupe hover:text-lavender p-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveRelationship?.(link.id)}
                          aria-label="Remove relationship"
                          className="text-taupe hover:text-[#9E3524] p-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          {memberCousins.length > 0 && (
            <div className="pt-1 space-y-1.5">
              <p className="text-[11px] font-medium text-lavender flex items-center gap-1">
                <GitMerge className="w-3 h-3" />
                Derived Cousins ({memberCousins.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {memberCousins.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectMember?.(c.other.id)}
                    className="px-2.5 py-1 rounded-lg bg-lavender-soft border border-lavender-border text-xs text-plum-ink hover:border-lavender cursor-pointer"
                  >
                    {c.other.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {members.length > 1 && (
            <form onSubmit={handleLinkSubmit} className="space-y-2 pt-2">
              <p className="text-[11px] font-medium text-taupe">Add Relationship</p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={relType}
                  onChange={(e) => setRelType(e.target.value)}
                  aria-label="Relationship type"
                  className="px-2.5 py-2 rounded-xl bg-warm-white border border-beige-border text-xs text-plum-ink outline-none focus:border-lavender"
                >
                  {RELATIONSHIP_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  value={relTargetId}
                  onChange={(e) => setRelTargetId(e.target.value)}
                  aria-label="Choose relative"
                  className="flex-1 min-w-[140px] px-2.5 py-2 rounded-xl bg-warm-white border border-beige-border text-xs text-plum-ink outline-none focus:border-lavender"
                >
                  <option value="">Choose relative…</option>
                  {members
                    .filter((m) => m.id !== member.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.relation})
                      </option>
                    ))}
                </select>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!relTargetId}
                  className="!bg-lavender hover:!bg-lavender-hover"
                >
                  Link
                </Button>
              </div>
              {relError && (
                <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3 py-1.5">
                  {relError}
                </p>
              )}
            </form>
          )}

          {/* Explain Relationship via Sarvam 105B */}
          {members.length > 1 && (
            <div className="pt-3 border-t border-beige-border/80 space-y-2">
              <p className="text-[11px] font-medium text-taupe">
                Explain Relationship
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={explainTargetId}
                  onChange={(e) => setExplainTargetId(e.target.value)}
                  className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-xl bg-warm-white border border-beige-border text-xs text-plum-ink outline-none"
                >
                  <option value="">Select another relative…</option>
                  {members
                    .filter((m) => m.id !== member.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExplainRelationship}
                  disabled={!explainTargetId || explainLoading}
                >
                  {explainLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  Explain
                </Button>
              </div>
              {explainResult && (
                <div className="rounded-xl bg-lavender-soft/65 border border-lavender-border px-3.5 py-2.5 text-xs text-plum-ink leading-relaxed">
                  {explainResult.explanation}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Connected Stories, Photos & Events */}
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe">
              Recorded Memories ({linkedMemories.length})
            </h4>
            {linkedMemories.length === 0 ? (
              <p className="text-xs text-taupe italic">
                No memories recorded for {member.name.split(' ')[0]} yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {linkedMemories.slice(0, 5).map((mem) => (
                  <li key={mem.id}>
                    <Link
                      to={`/memories/${mem.id}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-ivory border border-beige-border text-xs text-plum-ink hover:border-lavender transition-colors"
                    >
                      <span className="truncate font-medium">{mem.title}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-lavender shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe flex items-center gap-1.5">
              <Images className="w-3.5 h-3.5 text-lavender" />
              Connected Photographs ({linkedPhotos.length})
            </h4>
            {linkedPhotos.length === 0 ? (
              <p className="text-xs text-taupe italic">No connected photographs yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {linkedPhotos.slice(0, 6).map((photo) => {
                  const src = photo.media_url || photo.imageUrl;
                  return (
                    <Link
                      key={photo.id}
                      to="/gallery"
                      title={photo.title}
                      className="h-16 w-16 rounded-xl overflow-hidden border border-beige-border bg-beige hover:opacity-90 transition-opacity"
                    >
                      {src ? (
                        <img
                          src={src}
                          alt={photo.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-[10px] text-taupe px-1 text-center">
                          {photo.title}
                        </div>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-lavender" />
              Important Family Events ({events.length})
            </h4>
            {events.length === 0 ? (
              <p className="text-xs text-taupe italic">
                Add birth dates or record stories to build {member.name.split(' ')[0]}’s event timeline.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {events.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-ivory border border-beige-border"
                  >
                    <span className="text-plum-ink font-medium truncate">{ev.title}</span>
                    <span className="text-taupe tabular-nums shrink-0">{ev.date}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default MemberProfileDrawer;
