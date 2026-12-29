import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Edit3,
  Languages,
  Loader2,
  MapPin,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { Button } from '../Button';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';
import { SARVAM_LANGUAGES } from '../../utils/sarvamHelpers';
import { CATEGORY_STYLE, formatEventDate } from './timelineUtils';

export function EventDetailsDrawer({
  event,
  memories = [],
  onClose,
  onEdit,
  onDelete,
  onUploadPhotos,
  onConnectMemory,
  onEventUpdated,
  onShowToast,
}) {
  const fileRef = useRef(null);
  const prevAudioRef = useRef('');

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedMemId, setSelectedMemId] = useState('');
  const [aiLang, setAiLang] = useState('en-IN');
  const [storyText, setStoryText] = useState('');
  const [summaryText, setSummaryText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [translatedLang, setTranslatedLang] = useState('');
  const [storyLoading, setStoryLoading] = useState(false);
  const [transLoading, setTransLoading] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    setConfirmDelete(false);
    setSelectedMemId('');
    setStoryText(event?.aiStory || '');
    setSummaryText(event?.aiSummary || '');
    setTranslatedText(event?.translatedDescription || '');
    setTranslatedLang(event?.translatedLanguage || '');
    setAiError('');
    if (prevAudioRef.current) {
      URL.revokeObjectURL(prevAudioRef.current);
      prevAudioRef.current = '';
    }
    setAudioUrl('');
  }, [event?.id]);

  useEffect(
    () => () => {
      if (prevAudioRef.current) URL.revokeObjectURL(prevAudioRef.current);
    },
    []
  );

  if (!event) return null;

  const badgeTone = CATEGORY_STYLE[event.category] || CATEGORY_STYLE.Other;
  const availableMemories = memories.filter(
    (m) => !(event.memories || []).some((em) => em.id === m.id)
  );

  const handleGenerateStory = async () => {
    setAiError('');
    if (!hasAccessToken()) {
      setAiError('Story writing is unavailable right now. Please try again later.');
      return;
    }
    setStoryLoading(true);
    const res = await sarvamApi.generateEventStory(event.id, aiLang, true);
    setStoryLoading(false);
    if (!res.ok || !res.data) {
      setAiError(res.error || 'Could not generate event story right now.');
      return;
    }
    setStoryText(res.data.story || '');
    setSummaryText(res.data.summary || '');
    onEventUpdated?.({
      ...event,
      aiStory: res.data.story || '',
      aiSummary: res.data.summary || '',
    });
    onShowToast?.('Event story created from your details');
  };

  const handleTranslate = async () => {
    const source = (storyText || event.description || event.title).trim();
    if (!source) return;
    setAiError('');
    if (!hasAccessToken()) {
      setAiError('Translation is unavailable right now. Please try again later.');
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
    setTranslatedText(output);
    setTranslatedLang(aiLang);
    if (event._fromApi) {
      sarvamApi.updateTimelineEvent(event.id, {
        translated_description: output,
        translated_language: aiLang,
      });
    }
  };

  const handleReadAloud = async () => {
    const text = (translatedText || storyText || event.description || event.title).trim();
    setAiError('');
    if (!hasAccessToken()) {
      setAiError('Read aloud is unavailable right now. Please try again later.');
      return;
    }
    setAudioLoading(true);
    const res = await sarvamApi.speakText(
      text.slice(0, 1200),
      translatedText ? translatedLang : aiLang
    );
    setAudioLoading(false);
    if (!res.ok || !res.data) {
      setAiError(res.error || 'Voice playback failed.');
      return;
    }
    if (prevAudioRef.current) URL.revokeObjectURL(prevAudioRef.current);
    const nextUrl = URL.createObjectURL(res.data);
    prevAudioRef.current = nextUrl;
    setAudioUrl(nextUrl);
  };

  return (
    <div className="rounded-3xl bg-warm-white border border-beige-border p-5 sm:p-7 shadow-[0_8px_32px_-12px_rgba(43,31,22,0.14)] heritage-fade space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-medium border ${badgeTone}`}>
              {event.category}
            </span>
            {event.generation && (
              <span className="px-2.5 py-0.5 rounded-lg text-[11px] bg-beige text-umber border border-beige-border">
                {event.generation}
              </span>
            )}
          </div>
          <h3 className="font-serif text-2xl sm:text-3xl text-plum-ink font-medium">
            {event.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-taupe tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-lavender" />
              {formatEventDate(event.eventDate)}
            </span>
            {(event.location || event.city) && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-lavender" />
                {event.location || event.city}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close event details"
          className="self-end sm:self-start p-2 rounded-xl text-taupe hover:text-plum-ink hover:bg-beige cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="outline" size="sm" onClick={() => onEdit?.(event)}>
          <Edit3 className="w-3.5 h-3.5" />
          Edit Event
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = Array.from(e.target.files || []);
            if (list.length) onUploadPhotos?.(event.id, list);
          }}
        />
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
          <Upload className="w-3.5 h-3.5" />
          Add Photos
        </Button>
        <Button variant="subtle" size="sm" onClick={() => setConfirmDelete((v) => !v)}>
          <Trash2 className="w-3.5 h-3.5" />
          Delete
        </Button>
      </div>

      {confirmDelete && (
        <div className="rounded-2xl bg-[#FBECE9] border border-[#EBC6BF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#6B2B1E]">
            Delete <strong>{event.title}</strong> from your timeline? Linked family members and saved memories remain safe.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="subtle" size="sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <button
              type="button"
              onClick={() => {
                onDelete?.(event.id);
                setConfirmDelete(false);
                onClose?.();
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[#9E3524] text-white hover:bg-[#822B1D] cursor-pointer"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Event Description & Sarvam AI Story/Translation/Audio */}
      <div className="rounded-2xl bg-ivory border border-beige-border p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe">
            Story &amp; Details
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
          {event.description || 'No description added yet. Edit this event to share the full story.'}
        </p>

        {summaryText && (
          <p className="text-xs text-lavender font-medium bg-lavender-soft/60 border border-lavender-border rounded-xl px-3.5 py-2">
            {summaryText}
          </p>
        )}

        {storyText && (
          <div className="rounded-xl bg-warm-white border border-beige-border p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-taupe">Full Story</p>
            <p className="text-sm text-plum-ink leading-relaxed whitespace-pre-line">{storyText}</p>
          </div>
        )}

        {translatedText && (
          <div className="rounded-xl bg-lavender-soft/60 border border-lavender-border p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-lavender">
              Translation ({translatedLang})
            </p>
            <p className="text-sm text-plum-ink leading-relaxed whitespace-pre-line">
              {translatedText}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="secondary" size="sm" onClick={handleGenerateStory} disabled={storyLoading}>
            {storyLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Write Story
          </Button>
          <Button variant="outline" size="sm" onClick={handleTranslate} disabled={transLoading}>
            {transLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
            Translate
          </Button>
          <Button variant="outline" size="sm" onClick={handleReadAloud} disabled={audioLoading}>
            {audioLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
            Read Aloud
          </Button>
        </div>

        {audioUrl && <audio controls src={audioUrl} className="w-full h-9 mt-2" />}

        {aiError && (
          <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3 py-2">
            {aiError}
          </p>
        )}
      </div>

      {/* Photographs */}
      {(event.photos || []).length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe">
            Event Photographs ({event.photos.length})
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {event.photos.map((ph) => (
              <div key={ph.id} className="rounded-xl overflow-hidden border border-beige-border bg-beige aspect-square">
                {ph.mediaUrl ? (
                  <img src={ph.mediaUrl} alt={ph.caption || event.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-xs text-taupe p-2 text-center">
                    {ph.caption || 'Photograph'}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Family Members & Connected Memories */}
      <div className="grid md:grid-cols-2 gap-6 pt-3 border-t border-beige-border">
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-lavender" />
            Family Members Involved ({(event.familyMembers || []).length})
          </h4>
          {(event.familyMembers || []).length === 0 ? (
            <p className="text-xs text-taupe italic">No family members tagged yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {event.familyMembers.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-ivory border border-beige-border text-xs text-plum-ink"
                >
                  <span className="font-medium">{m.name}</span>
                  {m.relation && <span className="text-taupe">· {m.relation}</span>}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-taupe">
            Connected Family Memories ({(event.memories || []).length})
          </h4>
          {(event.memories || []).length === 0 ? (
            <p className="text-xs text-taupe italic">No recorded memories linked yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {event.memories.map((mem) => (
                <li key={mem.id}>
                  <Link
                    to={`/memories/${mem.id}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-ivory border border-beige-border text-xs text-plum-ink hover:border-lavender"
                  >
                    <span className="truncate font-medium">{mem.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-lavender shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {availableMemories.length > 0 && (
            <div className="flex items-center gap-2 pt-1">
              <select
                value={selectedMemId}
                onChange={(e) => setSelectedMemId(e.target.value)}
                aria-label="Connect existing memory"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-warm-white border border-beige-border text-xs text-plum-ink outline-none"
              >
                <option value="">Connect a saved memory…</option>
                {availableMemories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedMemId}
                onClick={() => {
                  onConnectMemory?.(event.id, selectedMemId);
                  setSelectedMemId('');
                }}
              >
                Link
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default EventDetailsDrawer;
