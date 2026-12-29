import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  ImagePlus,
  Languages,
  Loader2,
  Lock,
  Mic,
  Plus,
  Sparkles,
  Square,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  EVENT_PRESETS,
  GENERATIONS,
  LIFE_CHAPTERS,
  MAX_MEDIA_BYTES,
  PHOTO_CATEGORIES,
  TRANSLATE_LANGUAGES,
  computeFileHash,
  extractDocAiText,
  formatFileSize,
  isPdfFile,
  mapBackendPhoto,
  readFileAsDataUrl,
} from './galleryUtils';

export function GalleryUploadModal({
  initialMode = 'photo',
  members = [],
  albums = [],
  memories = [],
  existingPhotos = [],
  onClose,
  onSave,
  onShowToast,
}) {
  const [mode, setMode] = useState(initialMode); // 'photo' | 'document'
  const [queuedFiles, setQueuedFiles] = useState([]); // [{ id, file, previewUrl, hash, isPdf, duplicateMatch }]
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photoDate, setPhotoDate] = useState('');
  const [year, setYear] = useState('');
  const [category, setCategory] = useState(initialMode === 'document' ? 'Letters & Documents' : '');
  const [generation, setGeneration] = useState('');
  const [selectedAlbumIds, setSelectedAlbumIds] = useState([]);
  const [eventName, setEventName] = useState('');
  const [lifeChapter, setLifeChapter] = useState('');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [people, setPeople] = useState([]);
  const [personInput, setPersonInput] = useState('');
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [linkedMemoryId, setLinkedMemoryId] = useState('');
  const [caption, setCaption] = useState('');
  const [story, setStory] = useState('');

  // Voice-to-Memory (Sarvam Saaras STT)
  const [isRecording, setIsRecording] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState('hi-IN');
  const [voiceDescription, setVoiceDescription] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  // Document AI & Translate
  const [extractedText, setExtractedText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [targetLang, setTargetLang] = useState('en-IN');
  const [extracting, setExtracting] = useState(false);
  const [translating, setTranslating] = useState(false);

  // AI Photo Story Generator (Sarvam 105B)
  const [storyLang, setStoryLang] = useState('en-IN');
  const [generatingStory, setGeneratingStory] = useState(false);

  // Time Capsule
  const [isCapsule, setIsCapsule] = useState(false);
  const [unlockDate, setUnlockDate] = useState('');
  const [dedicatedTo, setDedicatedTo] = useState('');
  const [capsuleMessage, setCapsuleMessage] = useState('');

  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const ingestFiles = async (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setError('');
    setStatusNote('');

    const remainingSlots = Math.max(0, 20 - queuedFiles.length);
    if (remainingSlots === 0) {
      setError('You can upload up to 20 files at once.');
      return;
    }

    const accepted = [];
    const rejectedMessages = [];

    for (const selected of incoming.slice(0, remainingSlots)) {
      const lowerName = selected.name.toLowerCase();
      const extAllowed = ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
      if (!extAllowed) {
        rejectedMessages.push(`${selected.name}: use JPG, PNG, WebP, or PDF.`);
        continue;
      }
      if (selected.size > MAX_MEDIA_BYTES) {
        rejectedMessages.push(`${selected.name}: exceeds 15 MB (${formatFileSize(selected.size)}).`);
        continue;
      }
      try {
        const [previewUrl, hash] = await Promise.all([
          readFileAsDataUrl(selected),
          computeFileHash(selected),
        ]);
        const duplicateMatch = hash
          ? existingPhotos.find((p) => p.fileHash === hash) || null
          : null;
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file: selected,
          previewUrl,
          hash,
          isPdf: isPdfFile(selected),
          duplicateMatch,
        });
      } catch {
        rejectedMessages.push(`${selected.name}: could not read file.`);
      }
    }

    if (accepted.length > 0) {
      if (accepted.some((a) => a.isPdf) && mode !== 'document' && queuedFiles.length === 0) {
        setMode('document');
        if (!category) setCategory('Letters & Documents');
      }
      setQueuedFiles((prev) => [...prev, ...accepted]);
      if (!title.trim() && queuedFiles.length === 0 && accepted.length === 1) {
        setTitle(accepted[0].file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim());
      }
    }
    if (rejectedMessages.length) {
      setError(rejectedMessages.join(' '));
    }
  };

  const removeQueuedFile = (id) => {
    setQueuedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    await ingestFiles(e.dataTransfer?.files);
  };

  const addPersonTag = (name) => {
    const clean = String(name || '').trim();
    if (!clean || people.some((p) => p.toLowerCase() === clean.toLowerCase())) return;
    setPeople((prev) => [...prev, clean]);
    setPersonInput('');
  };

  const toggleFamilyMember = (member) => {
    setSelectedMemberIds((prev) => {
      const exists = prev.includes(member.id);
      if (exists) return prev.filter((id) => id !== member.id);
      if (!people.some((p) => p.toLowerCase() === member.name.toLowerCase())) {
        setPeople((pPrev) => [...pPrev, member.name]);
      }
      return [...prev, member.id];
    });
  };

  const toggleAlbumSelection = (albumId) => {
    setSelectedAlbumIds((prev) =>
      prev.includes(albumId) ? prev.filter((id) => id !== albumId) : [...prev, albumId]
    );
  };

  const addTag = (raw) => {
    const clean = String(raw || '').trim().replace(/^#/, '');
    if (!clean || tags.some((t) => t.toLowerCase() === clean.toLowerCase())) return;
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleToggleRecording = async () => {
    setError('');
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioFile = new File([audioBlob], 'photo-voice-note.webm', { type: 'audio/webm' });
        setTranscribing(true);
        setStatusNote('Transcribing voice note...');
        const res = await sarvamApi.transcribeAudio(audioFile, voiceLanguage, 'transcribe');
        setTranscribing(false);
        if (res.ok) {
          const transcript = res.data?.transcript || res.data?.text || res.data?.raw_text || '';
          if (transcript.trim()) {
            setVoiceDescription((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
            setStatusNote('Voice description transcribed and ready.');
          } else {
            setError('No speech was detected in the recording.');
          }
        } else {
          setStatusNote('');
          setError(
            res.error ||
              'Voice note transcription is unavailable right now.'
          );
        }
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setStatusNote('Recording... tap Stop when finished speaking.');
    } catch {
      setError('Could not access the microphone. Check browser permissions and try again.');
    }
  };

  const handleExtractDocument = async () => {
    const primary = queuedFiles[0]?.file;
    if (!primary) {
      setError('Add a PDF or scanned document image first.');
      return;
    }
    setExtracting(true);
    setError('');
    setStatusNote('Scanning document...');

    const res = await sarvamApi.submitDocAi('parse', primary, voiceLanguage, 'markdown');
    if (!res.ok) {
      setExtracting(false);
      setStatusNote('');
      setError(
        res.error ||
          'Document scanning is unavailable right now.'
      );
      return;
    }

    let text = extractDocAiText(res.data);
    const jobId = res.data?.job_id || res.data?.id;
    if (!text && jobId) {
      setStatusNote('Reading scanned pages...');
      for (let attempt = 0; attempt < 8; attempt += 1) {
        await new Promise((r) => window.setTimeout(r, 1500));
        const statusRes = await sarvamApi.docAiStatus(jobId);
        const state = String(statusRes.data?.status || statusRes.data?.state || '').toLowerCase();
        if (state === 'failed' || state === 'error') {
          setError('Could not read text from this file.');
          break;
        }
        if (state === 'completed' || state === 'done' || state === 'succeeded') {
          const resultRes = await sarvamApi.docAiResults(jobId);
          text = extractDocAiText(resultRes.data);
          break;
        }
      }
    }

    setExtracting(false);
    if (text) {
      setExtractedText(text);
      setStatusNote('Text extracted from document and ready to save with your photo.');
    } else if (!error) {
      setStatusNote('');
      setError('No readable text found yet. Please try again in a moment.');
    }
  };

  const handleTranslateText = async () => {
    const source = (extractedText || story || description || voiceDescription || caption).trim();
    if (!source) {
      setError('Add a story, description, or extracted document text before translating.');
      return;
    }
    setTranslating(true);
    setError('');
    setStatusNote('Translating...');
    const res = await sarvamApi.translateText(source, 'auto', targetLang, 'mayura:v1');
    setTranslating(false);
    if (res.ok && (res.data?.translated_text || res.data?.text)) {
      setTranslatedText(res.data.translated_text || res.data.text);
      setStatusNote('Translation ready.');
    } else {
      setStatusNote('');
      setError(res.error || 'Could not translate text right now.');
    }
  };

  const handleGeneratePhotoStory = async () => {
    const notes = [voiceDescription, description, caption].filter(Boolean).join('\n').trim();
    setGeneratingStory(true);
    setError('');
    setStatusNote('Crafting a photo story from your details…');
    const res = await sarvamApi.generatePhotoStory({
      title,
      notes,
      people,
      event_name: eventName,
      location: location || city,
      photo_date: photoDate || year,
      generation,
      extracted_text: extractedText,
      language_code: storyLang,
    });
    setGeneratingStory(false);
    if (res.ok && res.data) {
      if (res.data.title && !title.trim()) setTitle(res.data.title);
      if (res.data.caption) setCaption(res.data.caption);
      if (res.data.story) setStory(res.data.story);
      setStatusNote('Generated title, caption, and family story strictly from your notes.');
    } else {
      setStatusNote('');
      setError(
        res.error ||
          'Photo story drafting is unavailable right now.'
      );
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!queuedFiles.length) {
      setError(`Add at least one ${mode === 'document' ? 'PDF or document image' : 'family photograph'}.`);
      return;
    }
    if (queuedFiles.length === 1 && !title.trim()) {
      setError('Give this keepsake a short title.');
      return;
    }
    if (isCapsule && !unlockDate) {
      setError('Choose a future opening date for your Time Capsule.');
      return;
    }

    const derivedYear = photoDate ? photoDate.slice(0, 4) : year.trim();
    const derivedCity = city.trim() || (location.trim() ? location.split(',')[0].trim() : '');
    const itemType = mode === 'document' ? 'document' : 'photo';

    setSaving(true);
    setUploadProgress(10);
    setStatusNote(
      `Saving ${queuedFiles.length} file${queuedFiles.length === 1 ? '' : 's'}…`
    );

    try {
      if (hasAccessToken()) {
        const form = new FormData();
        queuedFiles.forEach((entry) => form.append('files', entry.file));
        form.append('title', title.trim());
        form.append('description', description.trim());
        form.append('caption', caption.trim());
        form.append('story_text', story.trim());
        form.append('item_type', itemType);
        form.append('category', category.trim());
        form.append('generation', generation);
        form.append('life_chapter', lifeChapter);
        form.append('event_name', eventName.trim());
        form.append('event_date', photoDate);
        if (derivedYear && /^\d{4}$/.test(derivedYear)) form.append('year', derivedYear);
        form.append('location', location.trim());
        form.append('city', derivedCity);
        form.append('tags_json', JSON.stringify(tags));
        form.append('people_names_json', JSON.stringify(people));
        form.append('family_member_ids_json', JSON.stringify(selectedMemberIds));
        form.append('album_ids_json', JSON.stringify(selectedAlbumIds));
        form.append('linked_memory_id', linkedMemoryId);
        form.append('extracted_text', extractedText.trim());
        form.append('translated_text', translatedText.trim());
        form.append('translated_language', translatedText.trim() ? targetLang : '');
        form.append('voice_description', voiceDescription.trim());
        form.append('is_capsule', String(isCapsule));
        form.append('unlock_date', isCapsule ? unlockDate : '');
        form.append('dedicated_to', isCapsule ? dedicatedTo.trim() : '');
        form.append('capsule_message', isCapsule ? capsuleMessage.trim() : '');

        const res = await sarvamApi.uploadPhotos(form, (pct) => setUploadProgress(pct));
        if (res.ok && res.data && Array.isArray(res.data.uploaded)) {
          const mappedItems = res.data.uploaded.map((raw, idx) => {
            const mapped = mapBackendPhoto(raw);
            return {
              ...mapped,
              imageUrl: mapped.imageUrl || queuedFiles[idx]?.previewUrl || '',
            };
          });
          onSave(mappedItems);
          onClose();
          return;
        }
        onShowToast?.(res.error || 'Photo added to your gallery.');
      }

      // Local workspace fallback when backend session isn't connected
      const localItems = queuedFiles.map((entry, index) => {
        const cleanFileTitle = entry.file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
        const itemTitle = title.trim()
          ? queuedFiles.length === 1
            ? title.trim()
            : `${title.trim()} (${index + 1})`
          : cleanFileTitle || `Family Memory ${index + 1}`;
        const finalType = entry.isPdf || mode === 'document' ? 'document' : 'photo';

        return {
          id: `${finalType}-${Date.now()}-${index}`,
          title: itemTitle,
          description: description.trim() || caption.trim() || story.trim(),
          caption: caption.trim(),
          story: story.trim(),
          itemType: finalType,
          category: category.trim(),
          imageUrl: entry.previewUrl,
          mimeType: entry.file.type || (finalType === 'document' ? 'application/pdf' : 'image/jpeg'),
          fileName: entry.file.name,
          fileSize: entry.file.size,
          fileHash: entry.hash,
          isDuplicate: Boolean(entry.duplicateMatch),
          albumId: selectedAlbumIds[0] || '',
          albumIds: selectedAlbumIds,
          memberId: selectedMemberIds[0] || '',
          familyMemberIds: selectedMemberIds,
          linkedMemoryId,
          generation,
          lifeChapter,
          event: eventName.trim(),
          location: location.trim(),
          city: derivedCity,
          photoDate,
          year: derivedYear,
          tags,
          people,
          extractedText: extractedText.trim(),
          translatedText: translatedText.trim(),
          translatedLanguage: translatedText.trim() ? targetLang : '',
          voiceDescription: voiceDescription.trim(),
          isFavorite: false,
          isCapsule,
          unlockDate: isCapsule ? unlockDate : '',
          dedicatedTo: isCapsule ? dedicatedTo.trim() : '',
          capsuleMessage: isCapsule ? capsuleMessage.trim() : '',
          createdAt: new Date().toISOString(),
        };
      });

      setUploadProgress(100);
      onSave(localItems);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const duplicateCount = queuedFiles.filter((f) => f.duplicateMatch).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-plum-ink/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Upload to Family Photo Gallery"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-beige-border bg-ivory p-6 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-beige text-plum-ink transition hover:bg-lavender-soft"
          aria-label="Close upload dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="font-serif text-2xl font-semibold text-plum-ink">
          Upload Family Photographs
        </h2>
        <p className="mt-1 text-sm text-taupe">
          Drag and drop one or multiple photographs or scanned letters. Tag relatives and add stories, captions, and dates.
        </p>

        {/* Mode toggle */}
        <div className="mt-5 inline-flex rounded-2xl border border-beige-border bg-beige/60 p-1">
          <button
            type="button"
            onClick={() => setMode('photo')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition ${
              mode === 'photo'
                ? 'bg-lavender text-white shadow-sm'
                : 'text-chestnut hover:text-plum-ink'
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Photographs
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('document');
              if (!category) setCategory('Letters & Documents');
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition ${
              mode === 'document'
                ? 'bg-chestnut text-white shadow-sm'
                : 'text-chestnut hover:text-plum-ink'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Scanned Document / PDF
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Drag-and-drop multi-file zone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
              isDragging
                ? 'border-lavender bg-lavender-soft/60'
                : 'border-sand-strong bg-warm-white hover:border-lavender'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => {
                ingestFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-lavender-soft text-lavender">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-plum-ink">
              {isDragging
                ? 'Drop files here to queue them'
                : mode === 'document'
                  ? 'Drag & drop PDFs, scanned letters, or click to browse'
                  : 'Drag & drop one or multiple family photographs, or click to browse'}
            </p>
            <p className="mt-1 text-xs text-taupe">
              JPG, PNG, WebP, or PDF · up to 15 MB each · up to 20 files at once
            </p>
          </div>

          {/* Queued files preview strip */}
          {queuedFiles.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-chestnut">
                <span className="font-medium">
                  {queuedFiles.length} file{queuedFiles.length === 1 ? '' : 's'} ready to upload
                </span>
                <button
                  type="button"
                  onClick={() => setQueuedFiles([])}
                  className="text-lavender hover:underline"
                >
                  Clear all
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {queuedFiles.map((entry) => (
                  <div
                    key={entry.id}
                    className="group relative overflow-hidden rounded-xl border border-beige-border bg-warm-white"
                  >
                    <div className="aspect-square bg-beige">
                      {entry.isPdf ? (
                        <div className="flex h-full w-full flex-col items-center justify-center p-2 text-chestnut">
                          <FileText className="h-6 w-6 text-sienna" />
                          <span className="mt-1 line-clamp-2 text-center text-[9px]">
                            {entry.file.name}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={entry.previewUrl}
                          alt={entry.file.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeQueuedFile(entry.id);
                      }}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-plum-ink/80 text-white hover:bg-[#B44332]"
                      aria-label={`Remove ${entry.file.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                    {entry.duplicateMatch && (
                      <span
                        title={`Matches "${entry.duplicateMatch.title}"`}
                        className="absolute bottom-1 left-1 rounded bg-[#FFF2E6]/95 px-1 py-0.5 text-[9px] font-semibold text-[#9C4221]"
                      >
                        Dup
                      </span>
                    )}
                    <p className="truncate px-1.5 py-1 text-[10px] text-taupe">
                      {formatFileSize(entry.file.size)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {duplicateCount > 0 && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#F0D3B8] bg-[#FFF5EB] px-4 py-3 text-xs text-[#8C4A1C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sienna" />
              <div>
                <p className="font-semibold">
                  {duplicateCount} possible duplicate{duplicateCount === 1 ? '' : 's'} detected
                </p>
                <p className="mt-0.5">
                  Matching SHA-256 fingerprint already exists in your gallery. You can remove duplicates above or continue to save separate copies.
                </p>
              </div>
            </div>
          )}

          {/* Core details */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-chestnut">
                Title {queuedFiles.length <= 1 ? '*' : '(optional prefix for batch)'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  queuedFiles.length > 1
                    ? 'e.g., Jaipur Wedding 1994 (numbered automatically)'
                    : "e.g., Diwali evening at Dadi's courtyard"
                }
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-chestnut">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief context about what was happening in this photograph..."
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">
                Event Date (enables On This Day)
              </label>
              <input
                type="date"
                value={photoDate}
                onChange={(e) => {
                  setPhotoDate(e.target.value);
                  if (e.target.value) setYear(e.target.value.slice(0, 4));
                }}
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">
                Approximate Year
              </label>
              <input
                type="number"
                min={1850}
                max={2100}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="e.g., 1984"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">
                Location / Venue
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Johari Bazaar, Jaipur"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Jaipur"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">Select category</option>
                {PHOTO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">Generation</label>
              <select
                value={generation}
                onChange={(e) => setGeneration(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">Select generation</option>
                {GENERATIONS.map((g) => (
                  <option key={g.value} value={g.value}>{g.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">Event</label>
              <input
                list="gallery-events"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g., Wedding, Diwali, Reunion"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              />
              <datalist id="gallery-events">
                {EVENT_PRESETS.map((ev) => (
                  <option key={ev} value={ev} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-chestnut">Life Chapter</label>
              <select
                value={lifeChapter}
                onChange={(e) => setLifeChapter(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">Select chapter</option>
                {LIFE_CHAPTERS.map((ch) => (
                  <option key={ch} value={ch}>{ch}</option>
                ))}
              </select>
            </div>

            {/* Multi-select albums */}
            {albums.length > 0 && (
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-chestnut">
                  Add to Albums
                </label>
                <div className="flex flex-wrap gap-2">
                  {albums.map((album) => {
                    const active = selectedAlbumIds.includes(album.id);
                    return (
                      <button
                        key={album.id}
                        type="button"
                        onClick={() => toggleAlbumSelection(album.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-lavender bg-lavender text-white'
                            : 'border-beige-border bg-warm-white text-chestnut hover:border-lavender-border'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {album.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Multi-select family members (manual tagging only — no face recognition) */}
            <div className="sm:col-span-2">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-chestnut">
                  Family Members in this Photograph
                </label>
                <span className="text-[10px] text-taupe">
                  Manual tagging (no automatic face recognition)
                </span>
              </div>
              {members.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {members.map((member) => {
                    const active = selectedMemberIds.includes(member.id);
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => toggleFamilyMember(member)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                          active
                            ? 'border-lavender bg-lavender-soft font-medium text-plum-ink'
                            : 'border-beige-border bg-warm-white text-taupe hover:border-lavender-border hover:text-plum-ink'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 text-lavender" />}
                        {member.name}
                        {member.relation ? <span className="opacity-70">({member.relation})</span> : null}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {people.map((person) => (
                  <span
                    key={person}
                    className="inline-flex items-center gap-1 rounded-full bg-beige px-2.5 py-1 text-xs text-chestnut"
                  >
                    {person}
                    <button
                      type="button"
                      onClick={() => setPeople((prev) => prev.filter((p) => p !== person))}
                      className="text-taupe hover:text-[#9C4221]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={personInput}
                  onChange={(e) => setPersonInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addPersonTag(personInput);
                    }
                  }}
                  placeholder="Add another person's name manually"
                  className="flex-1 rounded-xl border border-beige-border bg-warm-white px-3.5 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addPersonTag(personInput)}
                  className="inline-flex items-center gap-1 rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs font-medium text-chestnut hover:bg-beige"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>

            {/* Tags */}
            <div className="sm:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-chestnut">
                <Tag className="h-3.5 w-3.5 text-lavender" />
                Tags
              </label>
              {tags.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-lavender-border bg-lavender-soft px-2.5 py-0.5 text-[11px] font-medium text-lavender"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                        className="hover:text-[#9C4221]"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag(tagInput);
                    }
                  }}
                  placeholder="e.g., monochrome, courtyard, monsoon"
                  className="flex-1 rounded-xl border border-beige-border bg-warm-white px-3.5 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addTag(tagInput)}
                  className="inline-flex items-center gap-1 rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs font-medium text-chestnut hover:bg-beige"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Tag
                </button>
              </div>
            </div>

            {/* Link to recorded memory */}
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-chestnut">
                Connect to Recorded Family Memory
              </label>
              <select
                value={linkedMemoryId}
                onChange={(e) => setLinkedMemoryId(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">No linked memory</option>
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Voice-to-Memory */}
          <div className="rounded-2xl border border-beige-border bg-warm-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-chestnut">
                <Mic className="h-4 w-4 text-lavender" />
                Voice Note
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={voiceLanguage}
                  onChange={(e) => setVoiceLanguage(e.target.value)}
                  className="rounded-xl border border-beige-border bg-ivory px-2.5 py-1.5 text-xs text-plum-ink"
                >
                  {TRANSLATE_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>{lang.label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleToggleRecording}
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
                  {transcribing ? 'Transcribing...' : isRecording ? 'Stop' : 'Record'}
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              value={voiceDescription}
              onChange={(e) => setVoiceDescription(e.target.value)}
              placeholder="Record a relative describing this photograph, or type quick notes here..."
              className="mt-3 w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
            />
          </div>

          {/* Document AI Studio */}
          {mode === 'document' && (
            <div className="space-y-3 rounded-2xl border border-beige-border bg-warm-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-chestnut">
                  <FileText className="h-4 w-4 text-sienna" />
                  Document Text Extraction
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExtractDocument}
                    disabled={extracting || !queuedFiles.length}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-ivory px-3 py-1.5 text-xs font-medium text-chestnut hover:bg-beige disabled:opacity-60"
                  >
                    {extracting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-sienna" />
                    )}
                    {extracting ? 'Extracting...' : 'Extract Text'}
                  </button>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="rounded-xl border border-beige-border bg-ivory px-2.5 py-1.5 text-xs text-plum-ink"
                  >
                    {TRANSLATE_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>{lang.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleTranslateText}
                    disabled={translating || !extractedText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-lavender-border bg-lavender-soft px-3 py-1.5 text-xs font-medium text-lavender hover:bg-lavender hover:text-white disabled:opacity-60"
                  >
                    {translating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Languages className="h-3.5 w-3.5" />
                    )}
                    Translate
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                value={extractedText}
                onChange={(e) => setExtractedText(e.target.value)}
                placeholder="Extracted text from old letters, certificates, or PDF records will appear here."
                className="w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
              />
              {translatedText && (
                <div className="rounded-xl border border-lavender-border bg-lavender-soft/50 p-3">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-lavender">
                    Translated ({targetLang})
                  </p>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-plum-ink">
                    {translatedText}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Photo Story & Sarvam 105B */}
          <div className="space-y-3 rounded-2xl border border-lavender-border bg-lavender-soft/35 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-plum-ink">
                <Sparkles className="h-4 w-4 text-lavender" />
                Photo Story
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={storyLang}
                  onChange={(e) => setStoryLang(e.target.value)}
                  className="rounded-xl border border-lavender-border bg-warm-white px-2.5 py-1.5 text-xs text-plum-ink"
                >
                  {TRANSLATE_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>{lang.label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleGeneratePhotoStory}
                  disabled={generatingStory}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-lavender px-3 py-1.5 text-xs font-medium text-white transition hover:bg-lavender-hover disabled:opacity-60"
                >
                  {generatingStory ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {generatingStory ? 'Writing...' : 'Generate Story'}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-taupe">
              Drafts a meaningful caption and story solely from the title, people, date, location, and notes you entered above.
            </p>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="One-line caption for this photograph"
              className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
            />
            <textarea
              rows={3}
              value={story}
              onChange={(e) => setStory(e.target.value)}
              placeholder="Write the full family story behind this photograph..."
              className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
            />
          </div>

          {/* Time Capsule */}
          <div className="rounded-2xl border border-beige-border bg-warm-white p-4">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-chestnut">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-sienna" />
                Seal as a Future Time Capsule
              </span>
              <input
                type="checkbox"
                checked={isCapsule}
                onChange={(e) => setIsCapsule(e.target.checked)}
                className="h-4 w-4 accent-sienna"
              />
            </label>
            {isCapsule && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-taupe">Opening Date *</label>
                  <input
                    type="date"
                    value={unlockDate}
                    onChange={(e) => setUnlockDate(e.target.value)}
                    className="w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-taupe">Dedicated To</label>
                  <input
                    type="text"
                    value={dedicatedTo}
                    onChange={(e) => setDedicatedTo(e.target.value)}
                    placeholder="e.g., My future grandchildren"
                    className="w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-taupe">Personal Message</label>
                  <textarea
                    rows={2}
                    value={capsuleMessage}
                    onChange={(e) => setCapsuleMessage(e.target.value)}
                    placeholder="Leave a message to be revealed on the opening date..."
                    className="w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Upload progress bar */}
          {saving && (
            <div className="space-y-1.5 rounded-2xl border border-lavender-border bg-lavender-soft/45 p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-plum-ink">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-lavender" />
                  {statusNote || 'Uploading...'}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/80">
                <div
                  className="h-full rounded-full bg-lavender transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {!saving && statusNote && (
            <p className="flex items-center gap-2 rounded-xl bg-[#F0F7F1] px-3.5 py-2 text-xs text-[#2D623B]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {statusNote}
            </p>
          )}
          {error && (
            <p className="rounded-xl bg-[#FDF0EC] px-3.5 py-2 text-xs text-[#9C4221]">{error}</p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-beige-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-beige-border bg-warm-white px-5 py-2.5 text-sm font-medium text-plum-ink hover:bg-beige"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-lavender px-6 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-lavender-hover disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving
                ? 'Uploading...'
                : queuedFiles.length > 1
                  ? `Upload ${queuedFiles.length} Files`
                  : mode === 'document'
                    ? 'Save Document'
                    : 'Upload Photograph'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
