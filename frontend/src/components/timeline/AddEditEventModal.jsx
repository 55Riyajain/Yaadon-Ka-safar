import { useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Sparkles, Upload, X } from 'lucide-react';
import { Button } from '../Button';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';
import { EVENT_CATEGORIES, GENERATION_GROUPS } from './timelineUtils';

export function AddEditEventModal({
  open,
  mode = 'add',
  initialEvent = null,
  members = [],
  memories = [],
  onClose,
  onSave,
}) {
  const fileRef = useRef(null);
  const docRef = useRef(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Life Milestone');
  const [eventDate, setEventDate] = useState('');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('');
  const [generation, setGeneration] = useState('');
  const [description, setDescription] = useState('');
  const [isMilestone, setIsMilestone] = useState(true);
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [selectedMemoryIds, setSelectedMemoryIds] = useState([]);
  const [photoFiles, setPhotoFiles] = useState([]);
  const [photoPreviews, setPhotoPreviews] = useState([]);
  const [source, setSource] = useState('manual');

  const [classifying, setClassifying] = useState(false);
  const [docLoading, setDocLoading] = useState(false);
  const [docNote, setDocNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setDocNote('');
    setSaving(false);
    setPhotoFiles([]);
    setPhotoPreviews([]);

    if (mode === 'edit' && initialEvent) {
      setTitle(initialEvent.title || '');
      setCategory(initialEvent.category || 'Life Milestone');
      setEventDate(initialEvent.eventDate || '');
      setLocation(initialEvent.location || '');
      setCity(initialEvent.city || '');
      setGeneration(initialEvent.generation || '');
      setDescription(initialEvent.description || '');
      setIsMilestone(Boolean(initialEvent.isMilestone));
      setSelectedMemberIds((initialEvent.familyMembers || []).map((m) => m.id));
      setSelectedMemoryIds((initialEvent.memories || []).map((m) => m.id));
      setSource(initialEvent.source || 'manual');
    } else {
      setTitle('');
      setCategory('Life Milestone');
      setEventDate('');
      setLocation('');
      setCity('');
      setGeneration('');
      setDescription('');
      setIsMilestone(true);
      setSelectedMemberIds([]);
      setSelectedMemoryIds([]);
      setSource('manual');
    }
  }, [open, mode, initialEvent]);

  if (!open) return null;

  const toggleId = (list, setList, id) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handlePhotoSelect = (fileList) => {
    const incoming = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (incoming.length === 0) return;
    const valid = incoming.filter((f) => f.size <= 15 * 1024 * 1024).slice(0, 10);
    setPhotoFiles((prev) => [...prev, ...valid].slice(0, 10));
    valid.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotoPreviews((prev) => [...prev, { name: file.name, url: reader.result }].slice(0, 10));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleClassifyWithPrism = async () => {
    if (!description.trim() && !title.trim()) {
      setError('Enter an event title or short note first.');
      return;
    }
    if (!hasAccessToken()) {
      setError('Auto-sort is unavailable right now. Please pick a category below.');
      return;
    }
    setError('');
    setClassifying(true);
    const res = await sarvamApi.classifyEventCategory(title, description || title);
    setClassifying(false);
    if (!res.ok || !res.data) {
      setError(res.error || 'Could not classify this event.');
      return;
    }
    if (res.data.category && EVENT_CATEGORIES.includes(res.data.category)) {
      setCategory(res.data.category);
    }
    if (typeof res.data.is_milestone === 'boolean') {
      setIsMilestone(res.data.is_milestone);
    }
    setDocNote(`Suggested category: ${res.data.category}`);
  };

  const handleExtractDocument = async (file) => {
    if (!file) return;
    if (!hasAccessToken()) {
      setError('Document scanning is unavailable right now. Please type the details below.');
      return;
    }
    setError('');
    setDocNote('');
    setDocLoading(true);
    const res = await sarvamApi.submitDocAi('digitise', file, 'en-IN', 'markdown');
    if (!res.ok || !res.data) {
      setDocLoading(false);
      setError(res.error || 'Could not process this document.');
      return;
    }
    const jobId = res.data.job_id || res.data.id || '';
    if (!jobId) {
      const text = res.data.text || res.data.markdown || res.data.content || '';
      if (text) {
        setDescription((prev) => (prev ? `${prev}\n\n${text}` : text).slice(0, 4800));
        setSource('doc_ai');
        setDocNote('Text copied from your document.');
      } else {
        setDocNote('Document submitted for scanning.');
      }
      setDocLoading(false);
      return;
    }

    // Check status once after brief wait; if still processing, inform user gracefully.
    let extractedText = '';
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await new Promise((r) => setTimeout(r, 1200));
      const statusRes = await sarvamApi.docAiStatus(jobId);
      const st = String(statusRes.data?.status || statusRes.data?.state || '').toLowerCase();
      if (['completed', 'succeeded', 'done'].includes(st)) {
        const resultRes = await sarvamApi.docAiResults(jobId);
        extractedText =
          resultRes.data?.text ||
          resultRes.data?.markdown ||
          resultRes.data?.content ||
          (resultRes.data?.raw_text ? resultRes.data.raw_text : '');
        break;
      }
      if (['failed', 'error'].includes(st)) {
        break;
      }
    }
    setDocLoading(false);

    if (extractedText) {
      setDescription((prev) => (prev ? `${prev}\n\n${extractedText}` : extractedText).slice(0, 4800));
      setSource('doc_ai');
      const isoMatch = extractedText.match(/\b(1[89]\d{2}|20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
      if (isoMatch && !eventDate) {
        setEventDate(isoMatch[0]);
      }
      setDocNote('Text extracted from document — please verify the date before saving.');
    } else {
      setDocNote(`Document scan started (ID: ${jobId}). You can add notes while processing finishes.`);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError('Please enter an event title.');
      return;
    }
    if (!eventDate) {
      setError('Please select the event date.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSave?.({
        mode,
        eventId: initialEvent?.id || null,
        payload: {
          title: title.trim(),
          category,
          event_date: eventDate,
          location: location.trim() || undefined,
          city: city.trim() || (location.trim() ? location.split(',')[0].trim() : undefined),
          generation: generation || undefined,
          description: description.trim() || undefined,
          is_milestone: isMilestone,
          source,
          family_member_ids: selectedMemberIds,
          memory_ids: selectedMemoryIds,
        },
        photoFiles,
        photoPreviews,
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Could not save timeline event.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-plum-ink/40 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl rounded-3xl bg-ivory border border-beige-border p-6 sm:p-8 relative max-h-[92vh] overflow-y-auto shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-5 right-5 p-2 rounded-xl text-taupe hover:text-plum-ink hover:bg-beige cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 className="font-serif text-2xl text-plum-ink font-medium">
          {mode === 'edit' ? 'Edit Timeline Event' : 'Add Timeline Event'}
        </h2>
        <p className="text-sm text-umber mt-1 mb-5">
          Add a family moment with its date, place, photos, relatives, and linked stories.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Document AI Import */}
          <div className="rounded-2xl bg-lavender-soft/60 border border-lavender-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-lavender shrink-0 mt-0.5" />
              <div className="text-xs text-plum-ink leading-snug">
                <p className="font-medium">Scan Invitation or Certificate</p>
                <p className="text-taupe">Extract text and dates from old family documents automatically.</p>
              </div>
            </div>
            <input
              ref={docRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleExtractDocument(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={docLoading}
              onClick={() => docRef.current?.click()}
              className="shrink-0"
            >
              {docLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {docLoading ? 'Scanning…' : 'Upload Doc'}
            </Button>
          </div>

          {docNote && (
            <p className="text-xs text-plum-ink bg-lavender-soft border border-lavender-border rounded-xl px-3.5 py-2">
              {docNote}
            </p>
          )}

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="ev-title" className="block text-xs font-medium text-plum-ink mb-1">
                Event Title *
              </label>
              <input
                id="ev-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Parents’ Wedding Ceremony"
                className="w-full px-3.5 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ev-date" className="block text-xs font-medium text-plum-ink mb-1">
                Event Date *
              </label>
              <input
                id="ev-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink tabular-nums focus:border-lavender outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ev-cat" className="block text-xs font-medium text-plum-ink mb-1">
                Category
              </label>
              <select
                id="ev-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              >
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ev-city" className="block text-xs font-medium text-plum-ink mb-1">
                City
              </label>
              <input
                id="ev-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Jaipur"
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
            <div>
              <label htmlFor="ev-gen" className="block text-xs font-medium text-plum-ink mb-1">
                Generation
              </label>
              <select
                id="ev-gen"
                value={generation}
                onChange={(e) => setGeneration(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              >
                <option value="">All / Shared</option>
                {GENERATION_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label htmlFor="ev-loc" className="block text-xs font-medium text-plum-ink mb-1">
                Full Venue / Location
              </label>
              <input
                id="ev-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Bapu Nagar, Jaipur, Rajasthan"
                className="w-full px-3.5 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none"
              />
            </div>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-warm-white border border-beige-border text-xs text-plum-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isMilestone}
                onChange={(e) => setIsMilestone(e.target.checked)}
                className="accent-lavender"
              />
              Big Moment
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ev-desc" className="text-xs font-medium text-plum-ink">
                Event Description
              </label>
              <button
                type="button"
                onClick={handleClassifyWithPrism}
                disabled={classifying}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-lavender hover:text-lavender-hover cursor-pointer"
              >
                {classifying ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                Auto-classify
              </button>
            </div>
            <textarea
              id="ev-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write what happened on this day, who gathered, and why it matters to your family…"
              className="w-full px-3.5 py-2 rounded-xl bg-warm-white border border-beige-border text-sm text-plum-ink focus:border-lavender outline-none resize-none"
            />
          </div>

          {/* Photographs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-plum-ink">Event Photographs (optional)</span>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => handlePhotoSelect(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-medium text-lavender hover:underline cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Add photos
              </button>
            </div>
            {photoPreviews.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photoPreviews.map((pv, idx) => (
                  <div key={`${pv.name}-${idx}`} className="relative h-16 w-16 rounded-xl overflow-hidden border border-beige-border">
                    <img src={pv.url} alt={pv.name} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoPreviews((prev) => prev.filter((_, i) => i !== idx));
                        setPhotoFiles((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      aria-label="Remove selected photo"
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-plum-ink/75 text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Related Family Members */}
          {members.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-plum-ink">Family Members Involved</span>
              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => {
                  const active = selectedMemberIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleId(selectedMemberIds, setSelectedMemberIds, m.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                        active
                          ? 'bg-lavender text-white border-lavender'
                          : 'bg-warm-white text-plum-ink border-beige-border hover:border-lavender-border'
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Connect Recorded Memories */}
          {memories.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-plum-ink">Connect Recorded Memories</span>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {memories.map((mem) => {
                  const active = selectedMemoryIds.includes(mem.id);
                  return (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => toggleId(selectedMemoryIds, setSelectedMemoryIds, mem.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                        active
                          ? 'bg-chestnut text-warm-white border-chestnut'
                          : 'bg-warm-white text-umber border-beige-border hover:border-sand-strong'
                      }`}
                    >
                      {mem.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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
              {mode === 'edit' ? 'Save Changes' : 'Add to Timeline'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddEditEventModal;
