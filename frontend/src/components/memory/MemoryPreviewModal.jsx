import { Calendar, Globe, MapPin, Mic, Sparkles, Tag, User, Volume2, X } from 'lucide-react';
import { formatDuration } from '../../data/memories';

export function MemoryPreviewModal({
  open,
  onClose,
  onConfirmSave,
  saving = false,
  preview,
}) {
  if (!open || !preview) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-plum-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-preview-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-beige-border bg-ivory shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-beige-border bg-warm-white px-6 py-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-lavender">
              Preview Before Saving
            </p>
            <h2
              id="memory-preview-title"
              className="font-serif text-xl font-medium text-plum-ink"
            >
              {preview.title || 'Untitled Memory'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-xl p-2 text-chestnut transition-colors hover:bg-beige"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {preview.photoUrl && (
            <div className="overflow-hidden rounded-2xl border border-beige-border bg-beige">
              <img
                src={preview.photoUrl}
                alt={preview.title || 'Memory preview'}
                referrerPolicy="no-referrer"
                className="h-52 w-full object-cover"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2 text-xs text-chestnut">
            {preview.memberName && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-2.5 py-1.5">
                <User className="h-3.5 w-3.5 text-lavender" />
                {preview.memberName}
              </span>
            )}
            {preview.category && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-lavender-border bg-lavender-soft px-2.5 py-1.5 text-plum-ink">
                <Tag className="h-3.5 w-3.5 text-lavender" />
                {preview.category}
              </span>
            )}
            {preview.eventDate && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-2.5 py-1.5 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-lavender" />
                {preview.eventDate}
              </span>
            )}
            {preview.location && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-2.5 py-1.5">
                <MapPin className="h-3.5 w-3.5 text-lavender" />
                {preview.location}
              </span>
            )}
            {preview.language && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-2.5 py-1.5">
                <Globe className="h-3.5 w-3.5 text-lavender" />
                {preview.language}
              </span>
            )}
          </div>

          {preview.audioUrl && (
            <div className="space-y-2 rounded-2xl border border-beige-border bg-warm-white p-4">
              <div className="flex items-center justify-between text-xs text-chestnut">
                <span className="inline-flex items-center gap-1.5 font-medium text-plum-ink">
                  <Volume2 className="h-3.5 w-3.5 text-lavender" />
                  {preview.audioFileName || 'Recorded Audio'}
                </span>
                <span className="tabular-nums text-taupe">
                  {preview.durationSec > 0 ? formatDuration(preview.durationSec) : 'Audio attached'}
                </span>
              </div>
              <audio src={preview.audioUrl} controls className="h-10 w-full" />
            </div>
          )}

          {preview.description && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-taupe">
                Story Description
              </p>
              <p className="rounded-xl border border-beige-border bg-warm-white px-4 py-3 text-sm leading-relaxed text-plum-ink">
                {preview.description}
              </p>
            </div>
          )}

          {preview.storyText && (
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-lavender">
                <Sparkles className="h-3.5 w-3.5" />
                Crafted Story
              </p>
              <div className="whitespace-pre-wrap rounded-xl border border-lavender-border bg-lavender-soft/60 px-4 py-3.5 text-sm leading-relaxed text-plum-ink">
                {preview.storyText}
              </div>
            </div>
          )}

          {preview.transcript && (
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-taupe">
                <Mic className="h-3.5 w-3.5 text-lavender" />
                Transcript / Notes
              </p>
              <div className="whitespace-pre-wrap rounded-xl border border-beige-border bg-warm-white px-4 py-3 text-sm leading-relaxed text-chestnut">
                {preview.transcript}
              </div>
            </div>
          )}

          {preview.narratedAudioUrl && (
            <div className="space-y-2 rounded-2xl border border-lavender-border bg-lavender-soft/50 p-4">
              <p className="text-xs font-medium text-plum-ink">Voice Narration Preview</p>
              <audio src={preview.narratedAudioUrl} controls className="h-10 w-full" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-beige-border bg-warm-white px-6 py-4">
          <span className="text-xs text-taupe">
            Ready to save to your family library.
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-beige-border bg-ivory px-4 py-2 text-sm font-medium text-chestnut transition-colors hover:bg-beige"
            >
              Back to Edit
            </button>
            <button
              type="button"
              onClick={onConfirmSave}
              disabled={saving}
              className="rounded-xl bg-lavender px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-lavender-hover disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Confirm & Save Memory'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MemoryPreviewModal;
