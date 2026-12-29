import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  Edit3,
  FileText,
  FolderOpen,
  Heart,
  Languages,
  Loader2,
  Lock,
  MapPin,
  Mic,
  Save,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';
import {
  PHOTO_CATEGORIES,
  TRANSLATE_LANGUAGES,
  extractDocAiText,
  formatCompleteDate,
  getCapsuleStatus,
  getMissingInfoFlags,
  getPhotoAlbumIds,
  isPdfFile,
} from './galleryUtils';

export function PhotoLightbox({
  photo,
  albums = [],
  members = [],
  relationships = [],
  memories = [],
  isDuplicate = false,
  onClose,
  onToggleFavorite,
  onUpdatePhoto,
  onDeletePhoto,
  onTogglePhotoAlbum,
  onOpenRestore,
  onConvertToMemory,
  onShowToast,
}) {
  const [splitPct, setSplitPct] = useState(50);
  const [viewMode, setViewMode] = useState(photo?.restoredImageUrl ? 'compare' : 'original');
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Edit form state
  const [editTitle, setEditTitle] = useState(photo?.title || '');
  const [editDescription, setEditDescription] = useState(photo?.description || '');
  const [editCaption, setEditCaption] = useState(photo?.caption || '');
  const [editStory, setEditStory] = useState(photo?.story || '');
  const [editDate, setEditDate] = useState(photo?.photoDate || '');
  const [editLocation, setEditLocation] = useState(photo?.location || '');
  const [editCity, setEditCity] = useState(photo?.city || '');
  const [editCategory, setEditCategory] = useState(photo?.category || '');
  const [editTags, setEditTags] = useState((photo?.tags || []).join(', '));
  const [editPeople, setEditPeople] = useState((photo?.people || []).join(', '));
  const [editMemoryId, setEditMemoryId] = useState(photo?.linkedMemoryId || '');
  const [savingEdit, setSavingEdit] = useState(false);

  // Sarvam AI state
  const [storyLang, setStoryLang] = useState('en-IN');
  const [targetLang, setTargetLang] = useState(photo?.translatedLanguage || 'en-IN');
  const [voiceLang, setVoiceLang] = useState('hi-IN');
  const [narrationLang, setNarrationLang] = useState('hi-IN');

  const [generatingStory, setGeneratingStory] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [narrationUrl, setNarrationUrl] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [extractingDoc, setExtractingDoc] = useState(false);
  const [converting, setConverting] = useState(false);

  // Content Studio (consent-gated voice narration)
  const [showStudio, setShowStudio] = useState(false);
  const [studioVoices, setStudioVoices] = useState([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState('');
  const [studioConsent, setStudioConsent] = useState(false);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioAudioUrl, setStudioAudioUrl] = useState('');

  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const docInputRef = useRef(null);

  useEffect(() => {
    setViewMode(photo?.restoredImageUrl ? 'compare' : 'original');
    setIsEditing(false);
    setConfirmDelete(false);
    setEditTitle(photo?.title || '');
    setEditDescription(photo?.description || '');
    setEditCaption(photo?.caption || '');
    setEditStory(photo?.story || '');
    setEditDate(photo?.photoDate || '');
    setEditLocation(photo?.location || '');
    setEditCity(photo?.city || '');
    setEditCategory(photo?.category || '');
    setEditTags((photo?.tags || []).join(', '));
    setEditPeople((photo?.people || []).join(', '));
    setEditMemoryId(photo?.linkedMemoryId || '');
    setActionError('');
    setActionSuccess('');
    setNarrationUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setStudioAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
  }, [photo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (narrationUrl) URL.revokeObjectURL(narrationUrl);
      if (studioAudioUrl) URL.revokeObjectURL(studioAudioUrl);
    };
  }, [narrationUrl, studioAudioUrl]);

  if (!photo) return null;

  const isDoc = isPdfFile(photo);
  const missingFlags = getMissingInfoFlags(photo);
  const capsule = getCapsuleStatus(photo);
  const linkedMemory = memories.find((m) => m.id === photo.linkedMemoryId);
  const linkedMember = members.find((m) => m.id === photo.memberId);
  const currentAlbumIds = getPhotoAlbumIds(photo);

  const relatedTreeLinks = linkedMember
    ? relationships
        .filter((r) => r.fromMemberId === linkedMember.id || r.toMemberId === linkedMember.id)
        .map((r) => {
          const otherId = r.fromMemberId === linkedMember.id ? r.toMemberId : r.fromMemberId;
          const other = members.find((m) => m.id === otherId);
          return other ? `${r.type} of ${other.name}` : null;
        })
        .filter(Boolean)
    : [];

  const persistUpdate = async (localPatch, apiPayload) => {
    onUpdatePhoto(photo.id, localPatch);
    if (photo.backendId && hasAccessToken() && apiPayload) {
      const res =
        photo.apiVersion === 'photos'
          ? await sarvamApi.updatePhoto(photo.backendId, apiPayload)
          : await sarvamApi.updateGalleryItem(photo.backendId, apiPayload);
      if (!res.ok) {
        setActionError(res.error || 'Could not save this change right now.');
      }
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTitle.trim()) {
      setActionError('Title cannot be empty.');
      return;
    }
    setSavingEdit(true);
    setActionError('');
    const parsedTags = editTags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    const parsedPeople = editPeople
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const derivedYear = editDate ? editDate.slice(0, 4) : photo.year;
    const derivedCity = editCity.trim() || (editLocation.trim() ? editLocation.split(',')[0].trim() : '');

    const localPatch = {
      title: editTitle.trim(),
      description: editDescription.trim(),
      caption: editCaption.trim(),
      story: editStory.trim(),
      photoDate: editDate,
      year: derivedYear ? String(derivedYear) : '',
      location: editLocation.trim(),
      city: derivedCity,
      category: editCategory,
      tags: parsedTags,
      people: parsedPeople,
      linkedMemoryId: editMemoryId,
    };

    const apiPayload =
      photo.apiVersion === 'photos'
        ? {
            title: localPatch.title,
            description: localPatch.description,
            caption: localPatch.caption,
            story_text: localPatch.story,
            event_date: editDate || undefined,
            year: derivedYear ? Number(derivedYear) : undefined,
            location: localPatch.location,
            city: localPatch.city,
            category: localPatch.category,
            tags: parsedTags,
            people_names: parsedPeople,
            linked_memory_id: editMemoryId || '',
          }
        : {
            title: localPatch.title,
            caption: localPatch.caption,
            story: localPatch.story,
            photo_date: editDate || undefined,
            year: derivedYear ? Number(derivedYear) : undefined,
            location: localPatch.location,
            people: parsedPeople,
            linked_memory_id: editMemoryId || '',
          };

    await persistUpdate(localPatch, apiPayload);
    setSavingEdit(false);
    setIsEditing(false);
    setActionSuccess('Photo details updated.');
    onShowToast?.('Photo details saved');
  };

  const handleGenerateStory = async () => {
    setGeneratingStory(true);
    setActionError('');
    setActionSuccess('');
    const res = await sarvamApi.generatePhotoStory({
      title: photo.title,
      notes: [photo.voiceDescription, photo.description, photo.caption, photo.story]
        .filter(Boolean)
        .join('\n'),
      people: photo.people || [],
      event_name: photo.event || '',
      location: photo.location || photo.city || '',
      photo_date: photo.photoDate || photo.year || '',
      generation: photo.generation || '',
      extracted_text: photo.extractedText || '',
      language_code: storyLang,
    });
    setGeneratingStory(false);
    if (res.ok && res.data) {
      const nextCaption = res.data.caption || photo.caption;
      const nextStory = res.data.story || photo.story;
      await persistUpdate(
        { caption: nextCaption, story: nextStory, description: photo.description || nextCaption },
        photo.apiVersion === 'photos'
          ? { caption: nextCaption, story_text: nextStory }
          : { caption: nextCaption, story: nextStory }
      );
      setActionSuccess('Caption and story drafted from your notes.');
    } else {
      setActionError(res.error || 'Story drafting is unavailable right now.');
    }
  };

  const handleTranslate = async () => {
    const source = (
      photo.extractedText ||
      photo.story ||
      photo.voiceDescription ||
      photo.description ||
      photo.caption ||
      ''
    ).trim();
    if (!source) {
      setActionError('Add a story, caption, or extracted text before translating.');
      return;
    }
    setTranslating(true);
    setActionError('');
    setActionSuccess('');
    const res = await sarvamApi.translateText(source, 'auto', targetLang, 'mayura:v1');
    setTranslating(false);
    if (res.ok && (res.data?.translated_text || res.data?.text)) {
      const translated = res.data.translated_text || res.data.text;
      await persistUpdate(
        { translatedText: translated, translatedLanguage: targetLang },
        { translated_text: translated, translated_language: targetLang }
      );
      setActionSuccess(`Translated (${targetLang}).`);
    } else {
      setActionError(res.error || 'Translation is unavailable right now.');
    }
  };

  const handleReadAloud = async () => {
    const source = (
      photo.translatedText ||
      photo.story ||
      photo.caption ||
      photo.description ||
      photo.extractedText ||
      ''
    ).trim();
    if (!source) {
      setActionError('Add a photo story or caption first to read it aloud.');
      return;
    }
    setSpeaking(true);
    setActionError('');
    setActionSuccess('');
    const res = await sarvamApi.speakText(source.slice(0, 1500), narrationLang);
    setSpeaking(false);
    if (res.ok && res.data instanceof Blob) {
      if (narrationUrl) URL.revokeObjectURL(narrationUrl);
      setNarrationUrl(URL.createObjectURL(res.data));
      setActionSuccess('Ready to listen.');
    } else {
      setActionError(
        res.error || 'Read aloud is unavailable right now.'
      );
    }
  };

  const handleAttachDocumentScan = async (e) => {
    const scanFile = e.target.files?.[0];
    e.target.value = '';
    if (!scanFile) return;
    setExtractingDoc(true);
    setActionError('');
    setActionSuccess('');
    const res = await sarvamApi.submitDocAi('parse', scanFile, voiceLang, 'markdown');
    if (!res.ok) {
      setExtractingDoc(false);
      setActionError(
        res.error || 'Document scanning is unavailable right now.'
      );
      return;
    }
    let text = extractDocAiText(res.data);
    const jobId = res.data?.job_id || res.data?.id;
    if (!text && jobId) {
      for (let i = 0; i < 8; i += 1) {
        await new Promise((r) => window.setTimeout(r, 1500));
        const statusRes = await sarvamApi.docAiStatus(jobId);
        const state = String(statusRes.data?.status || statusRes.data?.state || '').toLowerCase();
        if (state === 'failed' || state === 'error') break;
        if (state === 'completed' || state === 'done' || state === 'succeeded') {
          const resultRes = await sarvamApi.docAiResults(jobId);
          text = extractDocAiText(resultRes.data);
          break;
        }
      }
    }
    setExtractingDoc(false);
    if (text) {
      const merged = photo.extractedText ? `${photo.extractedText}\n\n${text}` : text;
      await persistUpdate({ extractedText: merged }, { extracted_text: merged });
      setActionSuccess('Extracted document text saved alongside this photograph.');
    } else {
      setActionError('No readable text found yet. Please try again.');
    }
  };

  const handleOpenContentStudio = async () => {
    setShowStudio((v) => !v);
    if (!showStudio && studioVoices.length === 0 && hasAccessToken()) {
      setStudioLoading(true);
      const res = await sarvamApi.listVoices();
      setStudioLoading(false);
      if (res.ok && res.data) {
        const list = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data.voices)
            ? res.data.voices
            : [];
        setStudioVoices(list);
        if (list[0]?.voice_id || list[0]?.id) {
          setSelectedVoiceId(list[0].voice_id || list[0].id);
        }
      }
    }
  };

  const handleGenerateStudioNarration = async () => {
    if (!studioConsent) {
      setActionError('Explicit family-member consent is required before synthesizing with Content Studio.');
      return;
    }
    const text = (photo.story || photo.caption || photo.description || '').trim();
    if (!text || !selectedVoiceId) {
      setActionError('Add a story and select an approved voice profile first.');
      return;
    }
    setStudioLoading(true);
    setActionError('');
    const res = await sarvamApi.cloneSpeech({
      voice_id: selectedVoiceId,
      text: text.slice(0, 1500),
      language_code: narrationLang,
      consent_granted: true,
      subject_name: selectedVoiceId,
      consent_note: 'Confirmed inside Family Photo Gallery Story Studio.',
    });
    setStudioLoading(false);
    if (res.ok && res.data instanceof Blob) {
      if (studioAudioUrl) URL.revokeObjectURL(studioAudioUrl);
      setStudioAudioUrl(URL.createObjectURL(res.data));
      setActionSuccess('Narrated family-memory audio generated with Content Studio.');
    } else {
      setActionError(res.error || 'Could not generate Content Studio narration.');
    }
  };

  const handleVoiceNote = async () => {
    setActionError('');
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setActionError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const file = new File([new Blob(chunksRef.current, { type: 'audio/webm' })], 'voice.webm', {
          type: 'audio/webm',
        });
        setTranscribing(true);
        const res = await sarvamApi.transcribeAudio(file, voiceLang, 'transcribe');
        setTranscribing(false);
        if (res.ok && (res.data?.transcript || res.data?.text)) {
          const text = (res.data.transcript || res.data.text).trim();
          const merged = photo.voiceDescription ? `${photo.voiceDescription} ${text}` : text;
          await persistUpdate({ voiceDescription: merged }, { voice_description: merged });
          setActionSuccess('Spoken note transcribed and saved.');
        } else {
          setActionError(
            res.error || 'Speech-to-text is unavailable right now.'
          );
        }
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      setActionError('Could not access the microphone.');
    }
  };

  const handleConvertMemory = async () => {
    setConverting(true);
    setActionError('');
    try {
      await onConvertToMemory(photo);
      setActionSuccess('Saved to your Family Memory Library.');
    } catch (err) {
      setActionError(err?.message || 'Could not convert to a memory.');
    } finally {
      setConverting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-plum-ink/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={photo.title}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-beige-border bg-ivory shadow-2xl md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-warm-white/95 text-plum-ink shadow-md transition hover:bg-beige"
          aria-label="Close photo details"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left stage: Preview / Document / Original vs Restored */}
        <div className="flex flex-1 flex-col justify-between bg-[#2D2330] p-5 md:max-w-[52%]">
          <div className="flex flex-1 items-center justify-center">
            {capsule.isLocked ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#3B2E40] px-8 py-14 text-center text-[#F6F1F7]">
                <Lock className="mb-3 h-10 w-10 text-[#DFC9F0]" />
                <p className="font-serif text-xl font-semibold">Sealed Time Capsule</p>
                <p className="mt-2 text-sm text-[#E4D9EA]">{capsule.label}</p>
                <p className="mt-1 text-xs text-[#C6B8CF]">Opens on {photo.unlockDate}</p>
              </div>
            ) : isDoc ? (
              <div className="flex w-full max-w-sm flex-col items-center justify-center rounded-2xl bg-warm-white px-6 py-10 text-center shadow-lg">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-beige text-sienna">
                  <FileText className="h-7 w-7" />
                </div>
                <p className="font-serif text-lg font-semibold text-plum-ink">{photo.title}</p>
                <p className="mt-1 text-xs text-taupe">{photo.fileName || 'Archived Family Document'}</p>
                {photo.imageUrl && (
                  <a
                    href={photo.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-ivory px-4 py-2 text-xs font-medium text-chestnut hover:bg-beige"
                  >
                    Open Original Document
                  </a>
                )}
              </div>
            ) : viewMode === 'compare' && photo.restoredImageUrl ? (
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#1F1722]">
                <img
                  src={photo.restoredImageUrl}
                  alt={`Restored ${photo.title}`}
                  className="absolute inset-0 h-full w-full select-none object-contain"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <img
                    src={photo.imageUrl}
                    alt={`Original ${photo.title}`}
                    className="h-full w-full select-none object-contain"
                  />
                </div>
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90"
                  style={{ left: `${splitPct}%` }}
                >
                  <div className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[10px] font-bold text-plum-ink shadow">
                    ↔
                  </div>
                </div>
                <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">
                  Original
                </span>
                <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-lavender px-2 py-0.5 text-[10px] font-medium text-white">
                  Restored
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPct}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  aria-label="Compare original and restored photograph"
                  className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                />
              </div>
            ) : (
              <img
                src={
                  viewMode === 'restored' && photo.restoredImageUrl
                    ? photo.restoredImageUrl
                    : photo.imageUrl
                }
                alt={photo.title}
                className="max-h-[66vh] w-full rounded-2xl object-contain"
              />
            )}
          </div>

          {!isDoc && !capsule.isLocked && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {photo.restoredImageUrl &&
                  ['compare', 'original', 'restored'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setViewMode(m)}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium capitalize transition ${
                        viewMode === m
                          ? 'bg-lavender text-white'
                          : 'bg-white/10 text-[#EAE1EE] hover:bg-white/20'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => onOpenRestore(photo)}
                className="inline-flex items-center gap-1.5 rounded-full bg-warm-white/95 px-3.5 py-1.5 text-xs font-medium text-plum-ink transition hover:bg-beige"
              >
                <Wand2 className="h-3.5 w-3.5 text-lavender" />
                {photo.restoredImageUrl ? 'Edit Restoration' : 'Restore Old Photo'}
              </button>
            </div>
          )}
        </div>

        {/* Right panel: Details, Story, Albums, Sarvam AI */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-3 pr-8">
              <h2 className="font-serif text-xl font-semibold text-plum-ink">Edit Photo Details</h2>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Title"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-sm text-plum-ink"
                required
              />
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Short description"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
              />
              <input
                type="text"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                placeholder="One-line caption"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
                />
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
                >
                  <option value="">Category</option>
                  {PHOTO_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  placeholder="Location / Venue"
                  className="rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
                />
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="City"
                  className="rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
                />
              </div>
              <input
                type="text"
                value={editPeople}
                onChange={(e) => setEditPeople(e.target.value)}
                placeholder="People (comma-separated names)"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
              />
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                placeholder="Tags (comma-separated)"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
              />
              <textarea
                rows={3}
                value={editStory}
                onChange={(e) => setEditStory(e.target.value)}
                placeholder="Written story behind this photograph..."
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
              />
              <select
                value={editMemoryId}
                onChange={(e) => setEditMemoryId(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs text-plum-ink"
              >
                <option value="">Link to recorded family memory</option>
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </select>
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-lavender px-4 py-2 text-xs font-medium text-white hover:bg-lavender-hover disabled:opacity-60"
                >
                  {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-xl border border-beige-border bg-warm-white px-4 py-2 text-xs font-medium text-plum-ink hover:bg-beige"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <div>
                <div className="flex flex-wrap items-center gap-2 pr-8">
                  <span className="rounded-full bg-beige px-2.5 py-0.5 text-[11px] font-medium text-chestnut">
                    {isDoc ? 'Document' : 'Photograph'}
                  </span>
                  {photo.category && (
                    <span className="rounded-full border border-lavender-border bg-lavender-soft px-2.5 py-0.5 text-[11px] font-medium text-lavender">
                      {photo.category}
                    </span>
                  )}
                  {photo.generation && (
                    <span className="rounded-full bg-apricot px-2.5 py-0.5 text-[11px] font-medium text-chestnut">
                      {photo.generation}
                    </span>
                  )}
                  {isDuplicate && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF2E6] px-2.5 py-0.5 text-[11px] font-medium text-[#9C4221]">
                      <AlertTriangle className="h-3 w-3" />
                      Duplicate
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-start justify-between gap-3">
                  <h2 className="font-serif text-2xl font-semibold text-plum-ink">{photo.title}</h2>
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-beige-border bg-warm-white px-2.5 py-1.5 text-[11px] font-medium text-chestnut hover:border-lavender-border hover:bg-lavender-soft"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-taupe">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-lavender" />
                    {formatCompleteDate(photo)}
                  </span>
                  {(photo.location || photo.city) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-lavender" />
                      {photo.location || photo.city}
                    </span>
                  )}
                </div>
              </div>

              {missingFlags.length > 0 && (
                <div className="rounded-2xl border border-[#F0DCC7] bg-[#FFF8F1] px-3.5 py-2.5 text-xs text-[#8A5428]">
                  <span className="font-semibold">Missing details:</span> {missingFlags.join(', ')}
                </div>
              )}

              {/* Photo Story & Caption */}
              <div className="space-y-2 rounded-2xl border border-beige-border bg-warm-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-lavender">
                  Photo Story
                </p>
                {photo.caption && (
                  <p className="text-sm font-medium italic text-chestnut">&ldquo;{photo.caption}&rdquo;</p>
                )}
                {photo.story ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-plum-ink">
                    {photo.story}
                  </p>
                ) : photo.description ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-plum-ink">
                    {photo.description}
                  </p>
                ) : (
                  <p className="text-xs italic text-taupe">
                    No story written yet. Click Edit to add one, or draft it from your details below.
                  </p>
                )}
                {linkedMemory && (
                  <Link
                    to={`/memories/${linkedMemory.id}`}
                    onClick={onClose}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-lavender-soft px-2.5 py-1.5 text-xs font-medium text-lavender hover:bg-lavender hover:text-white"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Connected Memory: {linkedMemory.title}
                  </Link>
                )}
              </div>

              {photo.voiceDescription && (
                <div className="rounded-2xl border border-beige-border bg-beige/45 p-3.5">
                  <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-chestnut">
                    <Mic className="h-3 w-3 text-sienna" />
                    Spoken Family Note
                  </p>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-plum-ink">
                    {photo.voiceDescription}
                  </p>
                </div>
              )}

              {photo.extractedText && (
                <div className="rounded-2xl border border-beige-border bg-warm-white p-3.5">
                  <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-chestnut">
                    <FileText className="h-3 w-3 text-sienna" />
                    Extracted Text
                  </p>
                  <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-plum-ink">
                    {photo.extractedText}
                  </p>
                </div>
              )}

              {photo.translatedText && (
                <div className="rounded-2xl border border-lavender-border bg-lavender-soft/45 p-3.5">
                  <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-lavender">
                    <Languages className="h-3 w-3" />
                    Translation ({photo.translatedLanguage || targetLang})
                  </p>
                  <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-plum-ink">
                    {photo.translatedText}
                  </p>
                </div>
              )}

              {/* People & Tags */}
              {(photo.people?.length > 0 || photo.tags?.length > 0 || relatedTreeLinks.length > 0) && (
                <div className="space-y-2 border-t border-beige-border pt-4">
                  {photo.people?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Users className="mr-1 h-3.5 w-3.5 text-lavender" />
                      {photo.people.map((person) => (
                        <span
                          key={person}
                          className="rounded-full bg-beige px-2.5 py-1 text-xs text-chestnut"
                        >
                          {person}
                        </span>
                      ))}
                    </div>
                  )}
                  {photo.tags?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Tag className="mr-1 h-3.5 w-3.5 text-taupe" />
                      {photo.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-lavender-border bg-lavender-soft px-2 py-0.5 text-[10px] font-medium text-lavender"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {relatedTreeLinks.length > 0 && (
                    <p className="text-[11px] text-taupe">
                      Tree links for {linkedMember?.name}: {relatedTreeLinks.slice(0, 4).join(' · ')}
                    </p>
                  )}
                </div>
              )}

              {/* Multi-album toggle chips */}
              {albums.length > 0 && (
                <div className="space-y-2 border-t border-beige-border pt-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-chestnut">
                    <FolderOpen className="h-3.5 w-3.5 text-lavender" />
                    Albums
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {albums.map((album) => {
                      const assigned = currentAlbumIds.includes(album.id);
                      return (
                        <button
                          key={album.id}
                          type="button"
                          onClick={() => onTogglePhotoAlbum?.(photo, album)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            assigned
                              ? 'border-lavender bg-lavender text-white'
                              : 'border-beige-border bg-warm-white text-taupe hover:border-lavender-border hover:text-plum-ink'
                          }`}
                        >
                          {assigned && <Check className="h-3 w-3" />}
                          {album.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Sarvam AI Heritage Tools */}
          <div className="space-y-3 rounded-2xl border border-lavender-border bg-lavender-soft/30 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender">
              Photo Story Tools
            </p>

            {/* Row 1: Sarvam 105B + Bulbul Read Aloud */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={storyLang}
                onChange={(e) => setStoryLang(e.target.value)}
                className="rounded-xl border border-beige-border bg-warm-white px-2.5 py-1.5 text-xs text-plum-ink"
              >
                {TRANSLATE_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleGenerateStory}
                disabled={generatingStory}
                className="inline-flex items-center gap-1.5 rounded-xl bg-lavender px-3 py-1.5 text-xs font-medium text-white hover:bg-lavender-hover disabled:opacity-60"
              >
                {generatingStory ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Write Story
              </button>

              <select
                value={narrationLang}
                onChange={(e) => setNarrationLang(e.target.value)}
                className="rounded-xl border border-beige-border bg-warm-white px-2.5 py-1.5 text-xs text-plum-ink"
              >
                {TRANSLATE_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleReadAloud}
                disabled={speaking}
                className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-warm-white px-3 py-1.5 text-xs font-medium text-chestnut hover:bg-beige disabled:opacity-60"
              >
                {speaking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Volume2 className="h-3.5 w-3.5 text-lavender" />}
                Read Aloud
              </button>
            </div>

            {narrationUrl && (
              <audio controls src={narrationUrl} className="h-9 w-full rounded-xl" />
            )}

            {/* Row 2: Translate + Voice Note + Document AI scan attach */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="rounded-xl border border-beige-border bg-warm-white px-2.5 py-1.5 text-xs text-plum-ink"
              >
                {TRANSLATE_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleTranslate}
                disabled={translating}
                className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-warm-white px-3 py-1.5 text-xs font-medium text-chestnut hover:bg-beige disabled:opacity-60"
              >
                {translating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5 text-lavender" />}
                Translate
              </button>

              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                className="rounded-xl border border-beige-border bg-warm-white px-2.5 py-1.5 text-xs text-plum-ink"
              >
                {TRANSLATE_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleVoiceNote}
                disabled={transcribing}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-white transition ${
                  isRecording ? 'bg-[#B44332]' : 'bg-chestnut hover:bg-chestnut-hover'
                } disabled:opacity-60`}
              >
                {transcribing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isRecording ? (
                  <Square className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                {transcribing ? 'Transcribing...' : isRecording ? 'Stop Note' : 'Voice Note'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-lavender-border/60 pt-2.5">
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={handleAttachDocumentScan}
              />
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                disabled={extractingDoc}
                className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-warm-white px-3 py-1.5 text-xs font-medium text-chestnut hover:bg-beige disabled:opacity-60"
              >
                {extractingDoc ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5 text-sienna" />}
                {extractingDoc ? 'Extracting...' : 'Extract Letter Text'}
              </button>
              <button
                type="button"
                onClick={handleOpenContentStudio}
                className="inline-flex items-center gap-1.5 rounded-xl border border-lavender-border bg-warm-white px-3 py-1.5 text-xs font-medium text-lavender hover:bg-lavender hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Content Studio Narration
              </button>
            </div>

            {showStudio && (
              <div className="space-y-2.5 rounded-xl border border-lavender-border bg-warm-white p-3">
                <p className="text-[11px] font-medium text-plum-ink">
                  Consent-gated narration using an approved family voice profile.
                </p>
                {studioVoices.length > 0 ? (
                  <select
                    value={selectedVoiceId}
                    onChange={(e) => setSelectedVoiceId(e.target.value)}
                    className="w-full rounded-xl border border-beige-border bg-ivory px-2.5 py-1.5 text-xs text-plum-ink"
                  >
                    {studioVoices.map((v) => {
                      const vid = v.voice_id || v.id;
                      return (
                        <option key={vid} value={vid}>
                          {v.name || vid}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <p className="text-[11px] text-taupe">
                    {studioLoading
                      ? 'Loading approved voice profiles...'
                      : 'No cloned voice profiles found yet. Create a consented profile via Settings or use Read Aloud above.'}
                  </p>
                )}
                <label className="flex items-start gap-2 text-[11px] text-chestnut">
                  <input
                    type="checkbox"
                    checked={studioConsent}
                    onChange={(e) => setStudioConsent(e.target.checked)}
                    className="mt-0.5 accent-sienna"
                  />
                  <span>I confirm explicit family-member consent to synthesize this story audio.</span>
                </label>
                <button
                  type="button"
                  onClick={handleGenerateStudioNarration}
                  disabled={studioLoading || !selectedVoiceId || !studioConsent}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-lavender px-3 py-1.5 text-xs font-medium text-white disabled:opacity-55"
                >
                  {studioLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Generate Narrated Media
                </button>
                {studioAudioUrl && <audio controls src={studioAudioUrl} className="h-9 w-full" />}
              </div>
            )}
          </div>

          {actionSuccess && (
            <p className="rounded-xl bg-[#F0F7F1] px-3 py-2 text-xs text-[#2D623B]">{actionSuccess}</p>
          )}
          {actionError && (
            <p className="rounded-xl bg-[#FDF0EC] px-3 py-2 text-xs text-[#9C4221]">{actionError}</p>
          )}

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-beige-border pt-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onToggleFavorite(photo.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  photo.isFavorite
                    ? 'border-[#E6B8A2] bg-apricot text-sienna'
                    : 'border-beige-border bg-warm-white text-chestnut hover:bg-beige'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${photo.isFavorite ? 'fill-current' : ''}`} />
                {photo.isFavorite ? 'Favourited' : 'Favourite'}
              </button>
              <button
                type="button"
                onClick={handleConvertMemory}
                disabled={converting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs font-medium text-chestnut hover:bg-beige disabled:opacity-60"
              >
                {converting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5 text-lavender" />}
                Save as Memory
              </button>
            </div>

            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#9C4221]">Delete photo?</span>
                <button
                  type="button"
                  onClick={() => {
                    onDeletePhoto(photo.id);
                    onClose();
                  }}
                  className="rounded-xl bg-[#B44332] px-3 py-1.5 text-xs font-medium text-white"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl border border-beige-border bg-warm-white px-2.5 py-1.5 text-xs text-plum-ink"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#A13B2A] transition hover:bg-[#FDF0EC]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
