import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AudioLines,
  Bookmark,
  Check,
  Clock,
  Eye,
  FileAudio,
  Languages,
  Loader2,
  Mic,
  Pause,
  PenLine,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { MemoryPreviewModal } from '../components/memory/MemoryPreviewModal';
import { FAMILY_IMAGES } from '../data/familyMembers';
import { formatDuration, MEMORY_CATEGORIES, RECORDING_PROMPTS } from '../data/memories';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { mapBackendMemoryToLocal } from '../utils/memoryMapper';
import {
  formatPrismSummary,
  languageLabelToCode,
  SARVAM_LANGUAGES,
} from '../utils/sarvamHelpers';

const PHOTO_CHOICES = [
  { label: 'Family Veranda', url: FAMILY_IMAGES.heroVeranda },
  { label: 'Morning Kitchen', url: FAMILY_IMAGES.grandmotherKitchen },
  { label: 'Courtyard Swing', url: FAMILY_IMAGES.vintageCourtyard },
  { label: 'Heirloom Album', url: FAMILY_IMAGES.weddingAlbum },
  { label: 'Monsoon Chai', url: FAMILY_IMAGES.monsoonChai },
];

const MODE_TABS = [
  { id: 'record', label: 'Record Audio', icon: Mic },
  { id: 'upload', label: 'Upload Audio', icon: FileAudio },
  { id: 'write', label: 'Write Memory', icon: PenLine },
];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function RecordMemory({
  memories = [],
  members = [],
  user,
  onSaveMemory,
  onToggleBookmark,
  onDeleteMemory,
  onShowToast,
}) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [confirmClearDraft, setConfirmClearDraft] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [searchParams] = useSearchParams();
  const preselectedMember = searchParams.get('member') || '';

  const backendSignedIn = hasAccessToken();

  const [entryMode, setEntryMode] = useState('record'); // record | upload | write
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [memberId, setMemberId] = useState(
    members.some((m) => m.id === preselectedMember)
      ? preselectedMember
      : members[0]?.id || ''
  );
  const [customMemberName, setCustomMemberName] = useState('');
  const [language, setLanguage] = useState('Hindi');
  const [category, setCategory] = useState('Childhood');
  const [eventDate, setEventDate] = useState(todayIso());
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [generatedStory, setGeneratedStory] = useState('');
  const [aiTags, setAiTags] = useState([]);
  const [selectedPhoto, setSelectedPhoto] = useState(FAMILY_IMAGES.monsoonChai);
  const [photoUploadError, setPhotoUploadError] = useState('');
  const [isCapsule, setIsCapsule] = useState(false);
  const [unlockYear, setUnlockYear] = useState(String(new Date().getFullYear() + 15));
  const [dedicatedTo, setDedicatedTo] = useState('');
  const [promptIndex, setPromptIndex] = useState(0);
  const [hasRecordingConsent, setHasRecordingConsent] = useState(false);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [aiBusy, setAiBusy] = useState(''); // '' | 'upload' | 'saaras' | 'dictate' | 'story' | 'narrate' | 'translate' | 'prism' | 'pipeline'
  const [aiMessage, setAiMessage] = useState('');
  const [aiError, setAiError] = useState('');
  const [prismData, setPrismData] = useState(null);

  // Bulbul preview & Mayura translation state
  const [narratedPreviewUrl, setNarratedPreviewUrl] = useState('');
  const [translateTarget, setTranslateTarget] = useState('en-IN');
  const [translatedText, setTranslatedText] = useState('');

  // Recording / Audio state
  const [status, setStatus] = useState('idle'); // idle | recording | paused | ready
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioFileName, setAudioFileName] = useState('');
  const [uploadedStoragePath, setUploadedStoragePath] = useState('');
  const [micError, setMicError] = useState('');

  // Dictate voice-typing mini recorder (used inside Write Memory mode)
  const [dictating, setDictating] = useState(false);
  const dictateRecorderRef = useRef(null);
  const dictateStreamRef = useRef(null);
  const dictateChunksRef = useRef([]);

  const timerRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const uploadPhotoRef = useRef(null);
  const uploadAudioRef = useRef(null);

  useEffect(() => {
    if (preselectedMember && members.some((m) => m.id === preselectedMember)) {
      setMemberId(preselectedMember);
      const picked = members.find((m) => m.id === preselectedMember);
      if (picked?.language) setLanguage(picked.language);
    }
  }, [preselectedMember, members]);

  useEffect(() => {
    if (status === 'recording') {
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [status]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      dictateStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (narratedPreviewUrl) URL.revokeObjectURL(narratedPreviewUrl);
    };
  }, [audioUrl, narratedPreviewUrl]);

  const activeLangCode = languageLabelToCode(language);
  const chosenMemberObj = members.find((m) => m.id === memberId);
  const storytellerName = customMemberName.trim() || chosenMemberObj?.name || 'Family Member';
  const prismSummary = formatPrismSummary(prismData);

  const makeAudioFile = (fallbackName) => {
    if (audioBlob instanceof File) return audioBlob;
    return new File([audioBlob], fallbackName, { type: audioBlob.type || 'audio/webm' });
  };

  const clearAudioState = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl('');
    setAudioBlob(null);
    setAudioFileName('');
    setUploadedStoragePath('');
    setElapsedSec(0);
    setMicError('');
    setStatus('idle');
  };

  const startRecording = async () => {
    setError('');
    setMicError('');
    setAiError('');
    setUploadedStoragePath('');
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl('');
    }
    setAudioBlob(null);
    setAudioFileName('');

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Audio recording is not supported in this browser. Please upload an audio file or write your memory.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        stream.getTracks().forEach((t) => t.stop());
        if (blob.size > 0) {
          const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
          setAudioBlob(blob);
          setAudioFileName(`recorded-memory.${ext}`);
          setAudioUrl(URL.createObjectURL(blob));
          setStatus('ready');
        } else {
          setMicError('No audio was captured. Please check your microphone and try again.');
          setStatus('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setElapsedSec(0);
      setStatus('recording');
    } catch {
      setMicError('Microphone access was denied. Allow microphone permission in your browser, or switch to Upload Audio / Write Memory.');
      setStatus('idle');
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.pause();
      setStatus('paused');
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current?.state === 'paused') {
      mediaRecorderRef.current.resume();
      setStatus('recording');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setStatus('idle');
    }
  };

  const handleAudioFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validExt = /\.(wav|mp3|m4a|ogg|flac|webm)$/i.test(file.name);
    if (!file.type.startsWith('audio/') && !validExt) {
      setAiError('Please choose a supported audio file (WAV, MP3, M4A, OGG, FLAC, or WebM).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setAiError('Audio file exceeds the 15 MB limit.');
      return;
    }

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAiError('');
    setMicError('');
    setAudioBlob(file);
    setAudioFileName(file.name);
    setAudioUrl(URL.createObjectURL(file));
    setUploadedStoragePath('');
    setElapsedSec(0);
    setStatus('ready');

    if (backendSignedIn) {
      setAiBusy('upload');
      setAiMessage('Uploading audio…');
      const uploadRes = await sarvamApi.uploadMemoryAudio(file);
      setAiBusy('');
      if (uploadRes.ok && uploadRes.data?.storage_path) {
        setUploadedStoragePath(uploadRes.data.storage_path);
        setAiMessage(`Uploaded "${file.name}" securely to your family workspace.`);
        onShowToast?.('Audio uploaded to family storage');
      } else {
        setAiMessage('');
        setAiError(uploadRes.error || 'Could not pre-upload audio. It will upload again when you save.');
      }
    } else {
      onShowToast?.(`Loaded "${file.name}" — ready to preview`);
    }
  };

  const toggleVoiceTyping = async () => {
    if (dictating) {
      dictateRecorderRef.current?.stop();
      setDictating(false);
      return;
    }
    if (!backendSignedIn) {
      setAiError('Voice typing is unavailable right now. Please try again later.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAiError('Voice typing requires microphone support in this browser.');
      return;
    }
    try {
      setAiError('');
      setAiMessage('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      dictateStreamRef.current = stream;
      dictateChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) dictateChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(dictateChunksRef.current, { type: 'audio/webm' });
        if (!blob.size) return;
        setAiBusy('dictate');
        setAiMessage('Transcribing your spoken note…');
        const clip = new File([blob], 'dictate-note.webm', { type: blob.type || 'audio/webm' });
        const res = await sarvamApi.dictateClip(clip, activeLangCode, 'clean');
        setAiBusy('');
        if (!res.ok || !res.data) {
          setAiMessage('');
          setAiError(res.error || 'Could not transcribe this clip.');
          return;
        }
        const spoken = (res.data.text || res.data.transcript || res.data.output || '').trim();
        if (spoken) {
          setNotes((prev) => (prev ? `${prev}\n${spoken}` : spoken));
          setAiMessage('Voice typing added.');
        } else {
          setAiMessage('No speech detected in that short clip.');
        }
      };
      dictateRecorderRef.current = recorder;
      recorder.start();
      setDictating(true);
    } catch {
      setAiError('Microphone permission was denied for voice typing.');
    }
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoUploadError('Please choose a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoUploadError('Please choose a photograph smaller than 5 MB.');
      return;
    }
    setPhotoUploadError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setSelectedPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleTranscribeWithSaaras = async () => {
    if (!audioBlob) {
      setAiError('Record or upload audio first to transcribe it.');
      return null;
    }
    if (!backendSignedIn) {
      setAiError('Audio transcription is unavailable right now. Please try again later.');
      return null;
    }
    setAiError('');
    setAiMessage('');
    setAiBusy('saaras');
    const file = makeAudioFile(audioFileName || 'family-memory.webm');
    const res = await sarvamApi.transcribeMemoryAudio(file, activeLangCode, 'transcribe');
    setAiBusy('');
    if (!res.ok || !res.data) {
      setAiError(res.error || 'Audio transcription failed.');
      return null;
    }
    const transcript = (res.data.transcript || '').trim();
    if (transcript) {
      setNotes((prev) => (prev ? `${prev}\n\n${transcript}` : transcript));
      setAiMessage(`Audio transcribed successfully.`);
      return transcript;
    }
    setAiMessage('No speech was detected in the recording.');
    return null;
  };

  const handleGenerateStory = async (sourceOverride) => {
    const transcriptText = (sourceOverride ?? notes).trim();
    if (transcriptText.length < 5) {
      setAiError('Add a transcript or written notes first before generating a story.');
      return null;
    }
    if (!backendSignedIn) {
      setAiError('Story drafting is unavailable right now. Please try again later.');
      return null;
    }
    setAiError('');
    setAiMessage('');
    setAiBusy('story');
    const res = await sarvamApi.generateMemoryStoryText({
      transcript: transcriptText,
      title: title.trim() || 'Untitled family memory',
      memberName: storytellerName,
      languageCode: activeLangCode,
    });
    setAiBusy('');
    const crafted = (res.data?.story_text || res.data?.content || '').trim();
    if (!res.ok || !crafted) {
      setAiError(res.error || 'Could not generate a story right now.');
      return null;
    }
    setGeneratedStory(crafted);
    if (!description.trim()) {
      setDescription(crafted.slice(0, 200));
    }
    setAiMessage(`Story drafted from your transcript.`);
    return crafted;
  };

  const handleNarratePreview = async () => {
    const text = (generatedStory || notes || description).trim();
    if (text.length < 5) {
      setAiError('Write or generate a story first before previewing narration.');
      return;
    }
    if (!backendSignedIn) {
      setAiError('Voice narration is unavailable right now. Please try again later.');
      return;
    }
    setAiError('');
    setAiBusy('narrate');
    setAiMessage('Preparing voice narration…');
    const res = await sarvamApi.aiVoiceResponse(text.slice(0, 2000), activeLangCode);
    setAiBusy('');
    if (!res.ok || !res.data) {
      setAiMessage('');
      setAiError(res.error || 'Could not generate voice narration.');
      return;
    }
    if (narratedPreviewUrl) URL.revokeObjectURL(narratedPreviewUrl);
    setNarratedPreviewUrl(URL.createObjectURL(res.data));
    setAiMessage('Voice narration ready.');
  };

  const handleTranslate = async () => {
    const source = (generatedStory || notes || description).trim();
    if (source.length < 3) {
      setAiError('Add a story or transcript first before translating.');
      return;
    }
    if (!backendSignedIn) {
      setAiError('Translation is unavailable right now. Please try again later.');
      return;
    }
    setAiError('');
    setAiBusy('translate');
    setAiMessage('Translating memory…');
    const res = await sarvamApi.translateText(source.slice(0, 1000), 'auto', translateTarget, 'mayura:v1');
    setAiBusy('');
    if (!res.ok || !res.data?.translated_text) {
      setAiMessage('');
      setAiError(res.error || 'Translation failed.');
      return;
    }
    setTranslatedText(res.data.translated_text.trim());
    setAiMessage(`Translated to ${translateTarget}.`);
  };

  const handleAnalyzeWithPrism = async () => {
    const sample = `${title} ${description} ${notes} ${generatedStory}`.trim();
    if (sample.length < 5) {
      setAiError('Add a title, description, or notes first to suggest a category.');
      return;
    }
    if (!backendSignedIn) {
      setAiError('Category suggestions are unavailable right now. Please try again later.');
      return;
    }
    setAiError('');
    setAiBusy('prism');
    const res = await sarvamApi.classifyText(sample);
    setAiBusy('');
    if (!res.ok || !res.data) {
      setAiError(res.error || 'Could not suggest a category right now.');
      return;
    }
    setPrismData(res.data);
    const parsed = formatPrismSummary(res.data);
    if (parsed?.tags?.length) {
      setAiTags((prev) => Array.from(new Set([...prev, ...parsed.tags])));
    }
    setAiMessage('Category suggestion ready.');
  };

  const handleAutoProcess = async () => {
    if (!audioBlob && notes.trim().length < 5) {
      setAiError('Record or upload audio, or write notes first.');
      return;
    }
    if (!backendSignedIn) {
      setAiError('Automatic transcription and story drafting are unavailable right now.');
      return;
    }
    setAiError('');
    setAiBusy('pipeline');
    let workingText = notes.trim();

    if (audioBlob) {
      setAiMessage('Step 1/2: Transcribing audio…');
      const sttRes = await sarvamApi.transcribeMemoryAudio(
        makeAudioFile(audioFileName || 'family-memory.webm'),
        activeLangCode,
        'transcribe'
      );
      if (!sttRes.ok || !sttRes.data?.transcript) {
        setAiBusy('');
        setAiError(sttRes.error || 'Audio transcription failed.');
        return;
      }
      workingText = sttRes.data.transcript.trim();
      setNotes((prev) => (prev ? `${prev}\n\n${workingText}` : workingText));
    }

    setAiMessage('Step 2/2: Crafting readable story…');
    const storyRes = await sarvamApi.generateMemoryStoryText({
      transcript: workingText,
      title: title.trim() || 'Untitled family memory',
      memberName: storytellerName,
      languageCode: activeLangCode,
    });
    setAiBusy('');
    const crafted = (storyRes.data?.story_text || storyRes.data?.content || '').trim();
    if (!storyRes.ok || !crafted) {
      setAiError(storyRes.error || 'Story generation failed.');
      return;
    }
    setGeneratedStory(crafted);
    if (!description.trim()) setDescription(crafted.slice(0, 200));
    setAiMessage('Audio transcribed and story drafted. Preview and save below.');
  };

  const validateBeforeSave = () => {
    if (title.trim().length < 2) {
      setError('Please enter a title for this memory (at least 2 characters).');
      return false;
    }
    if (!audioBlob && !uploadedStoragePath && notes.trim().length < 3 && generatedStory.trim().length < 3 && description.trim().length < 3) {
      setError('Record or upload audio, or enter a memory story/description before saving.');
      return false;
    }
    setError('');
    return true;
  };

  const handleOpenPreview = () => {
    if (!validateBeforeSave()) return;
    setPreviewOpen(true);
  };

  const executeSave = async () => {
    if (!validateBeforeSave() || saving) return;

    const chosenMember = members.find((m) => m.id === memberId);
    const finalMemberName = customMemberName.trim() || chosenMember?.name || 'Family Member';
    const parsedDate = eventDate || todayIso();
    const parsedYear = parseInt(parsedDate.slice(0, 4), 10) || new Date().getFullYear();

    // Real backend save via POST /api/memories/record
    if (backendSignedIn) {
      setSaving(true);
      setError('');
      const form = new FormData();
      form.append('title', title.trim());
      if (description.trim()) form.append('description', description.trim());
      if (chosenMember?.id && /^[0-9a-f-]{36}$/i.test(chosenMember.id)) {
        form.append('family_member_id', chosenMember.id);
      }
      form.append('language', activeLangCode);
      form.append('category', category);
      if (location.trim()) form.append('location', location.trim());
      form.append('event_date', parsedDate);
      if (notes.trim()) form.append('transcript', notes.trim());
      if (generatedStory.trim()) form.append('story_text', generatedStory.trim());
      form.append('duration_sec', String(Math.max(0, elapsedSec)));
      form.append('has_recording_consent', String(hasRecordingConsent));

      if (uploadedStoragePath) {
        form.append('original_audio_path', uploadedStoragePath);
      } else if (audioBlob) {
        form.append('audio_file', makeAudioFile(audioFileName || 'family-memory.webm'));
      }

      const res = await sarvamApi.recordMemory(form);
      setSaving(false);

      if (!res.ok || !res.data) {
        setError(res.error || 'Could not save memory. Please try again.');
        setPreviewOpen(false);
        return;
      }

      const localCopy = mapBackendMemoryToLocal(res.data, selectedPhoto);
      onSaveMemory?.(localCopy);
      onShowToast?.('Memory saved to your family workspace');
      setPreviewOpen(false);
      navigate(`/memories/${res.data.id}`);
      return;
    }

    // Local browser save when backend session is not connected yet
    const text = notes.trim();
    const finalStoryParagraphs = (generatedStory || text || description)
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
    const finalDescription = (description || generatedStory || text).slice(0, 220);
    const combinedTags = Array.from(
      new Set([category.toLowerCase(), language.toLowerCase(), 'family', ...aiTags])
    );

    const created = onSaveMemory({
      title: title.trim(),
      memberId: chosenMember?.id || 'custom',
      memberName: finalMemberName,
      relation: chosenMember?.relation || 'Family Relative',
      recordedBy: user?.name || '',
      language,
      year: parsedYear,
      date: parsedDate,
      location: location.trim() || 'Family Home',
      category,
      aiCategory: prismSummary?.category
        ? prismSummary.category.charAt(0).toUpperCase() + prismSummary.category.slice(1)
        : '',
      aiSummary: description.trim(),
      sensitivityLevel: prismSummary?.sensitivity || '',
      durationSec: elapsedSec,
      hasAudio: Boolean(audioUrl),
      hasRecordingConsent,
      prismClassification: prismData || null,
      isFavorite: false,
      isCapsule,
      unlockYear: isCapsule
        ? Math.max(parseInt(unlockYear, 10) || new Date().getFullYear() + 10, new Date().getFullYear())
        : null,
      dedicatedTo: isCapsule ? dedicatedTo.trim() : '',
      imageUrl: selectedPhoto,
      imageCaption: `${title.trim()} — saved from ${location.trim() || 'family archive'}.`,
      description: finalDescription,
      story: finalStoryParagraphs,
      transcript: text
        ? [{ time: '00:00', speaker: finalMemberName.split(' ')[0], text }]
        : [],
      tags: combinedTags,
    });

    setPreviewOpen(false);
    navigate(`/memories/${created.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="mb-1 text-xs font-medium text-lavender">
            
          </p>
          <h1 className="font-serif text-3xl font-medium text-plum-ink sm:text-4xl">
            Record a Memory
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-chestnut sm:text-base">
            Preserve a family story by recording audio, uploading an existing clip, or writing it down in warm detail.
          </p>
        </div>

        {/* Clean entry mode tabs */}
        <div className="inline-flex rounded-2xl border border-beige-border bg-beige/70 p-1">
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = entryMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEntryMode(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-warm-white text-plum-ink shadow-xs'
                    : 'text-chestnut hover:text-plum-ink'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-lavender' : ''}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>


      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left column: Capture studio */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-3xl border border-beige-border bg-warm-white p-6 shadow-xs sm:p-7">
            <div className="mb-5 border-b border-beige-border pb-4">
              <div className="mb-1.5 flex items-center justify-between text-xs text-taupe">
                <span>Story prompt</span>
                <button
                  type="button"
                  onClick={() => setPromptIndex((p) => (p + 1) % RECORDING_PROMPTS.length)}
                  className="inline-flex items-center gap-1 font-medium text-lavender hover:text-lavender-hover cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Next prompt
                </button>
              </div>
              <p className="font-serif text-[17px] leading-snug text-plum-ink">
                “{RECORDING_PROMPTS[promptIndex]}”
              </p>
            </div>

            {entryMode === 'record' && (
              <div className="flex flex-col items-center text-center">
                <div className="relative my-2 flex items-center justify-center">
                  {status === 'recording' && (
                    <span className="absolute h-36 w-36 rounded-full bg-lavender-soft animate-ping [animation-duration:2s]" />
                  )}
                  <button
                    type="button"
                    onClick={
                      status === 'recording'
                        ? pauseRecording
                        : status === 'paused'
                          ? resumeRecording
                          : startRecording
                    }
                    aria-label={
                      status === 'recording'
                        ? 'Pause recording'
                        : status === 'paused'
                          ? 'Resume recording'
                          : 'Start recording'
                    }
                    className={`relative z-10 flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-full shadow-md transition-transform active:scale-95 cursor-pointer ${
                      status === 'recording'
                        ? 'bg-lavender text-white'
                        : 'bg-chestnut text-warm-white hover:bg-chestnut-hover'
                    }`}
                  >
                    {status === 'recording' ? (
                      <Pause className="h-8 w-8" />
                    ) : status === 'paused' ? (
                      <Play className="ml-1 h-8 w-8" />
                    ) : (
                      <Mic className="h-8 w-8" />
                    )}
                    <span className="text-[11px] font-medium">
                      {status === 'recording' ? 'Pause' : status === 'paused' ? 'Resume' : 'Record'}
                    </span>
                  </button>
                </div>

                <p className="mt-4 font-serif text-3xl font-medium tabular-nums text-plum-ink">
                  {formatDuration(elapsedSec)}
                </p>
                <p className="mt-1 text-xs text-taupe">
                  {status === 'idle' && `Ready to record in ${language}`}
                  {status === 'recording' && 'Recording from your microphone…'}
                  {status === 'paused' && 'Paused — tap Resume or Stop'}
                  {status === 'ready' && 'Recording captured — play back below'}
                </p>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {status === 'recording' && (
                    <button
                      type="button"
                      onClick={pauseRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-xs font-medium text-plum-ink hover:bg-beige cursor-pointer"
                    >
                      <Pause className="h-3.5 w-3.5 text-lavender" />
                      Pause
                    </button>
                  )}
                  {status === 'paused' && (
                    <button
                      type="button"
                      onClick={resumeRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-lavender-border bg-lavender-soft px-3.5 py-2 text-xs font-medium text-plum-ink hover:bg-lavender-soft/80 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 text-lavender" />
                      Resume
                    </button>
                  )}
                  {(status === 'recording' || status === 'paused') && (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-lavender px-3.5 py-2 text-xs font-medium text-white hover:bg-lavender-hover cursor-pointer"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      Stop Recording
                    </button>
                  )}
                  {status !== 'idle' && (
                    <button
                      type="button"
                      onClick={clearAudioState}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-warm-white px-3.5 py-2 text-xs font-medium text-chestnut hover:bg-beige cursor-pointer"
                    >
                      Clear Audio
                    </button>
                  )}
                </div>

                {micError && (
                  <div className="mt-4 flex w-full items-start gap-2 rounded-xl border border-[#EBC6BF] bg-[#FBECE9] px-3.5 py-2.5 text-left text-xs text-[#8F2F20]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{micError}</span>
                  </div>
                )}
              </div>
            )}

            {entryMode === 'upload' && (
              <div className="space-y-4">
                <input
                  ref={uploadAudioRef}
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm"
                  onChange={handleAudioFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadAudioRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-lavender-border bg-ivory px-5 py-8 text-center transition-colors hover:border-lavender hover:bg-lavender-soft/40 cursor-pointer"
                >
                  <FileAudio className="mb-2 h-8 w-8 text-lavender" />
                  <p className="text-sm font-medium text-plum-ink">
                    {audioFileName ? audioFileName : 'Choose an existing audio file'}
                  </p>
                  <p className="mt-1 text-xs text-taupe">
                    WAV, MP3, M4A, OGG, FLAC, or WebM · Max 15 MB
                  </p>
                </button>
              </div>
            )}

            {entryMode === 'write' && (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-chestnut">
                  Prefer typing? Write your story directly in the details panel, or use voice typing to capture short spoken notes cleanly.
                </p>
                <button
                  type="button"
                  onClick={toggleVoiceTyping}
                  disabled={aiBusy === 'dictate'}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition-colors cursor-pointer ${
                    dictating
                      ? 'bg-lavender text-white'
                      : 'border border-lavender-border bg-lavender-soft text-plum-ink hover:bg-lavender-soft/80'
                  }`}
                >
                  {aiBusy === 'dictate' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : dictating ? (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <AudioLines className="h-4 w-4 text-lavender" />
                  )}
                  {dictating ? 'Stop Voice Typing' : 'Voice Typing'}
                </button>
              </div>
            )}

            {/* Real audio playback before saving */}
            {audioUrl && (
              <div className="mt-6 space-y-3 border-t border-beige-border pt-5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-plum-ink">
                    {audioFileName || 'Audio Preview'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {uploadedStoragePath && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-lavender-soft px-2 py-0.5 text-[11px] font-medium text-lavender">
                        <Check className="h-3 w-3" />
                        Uploaded
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        clearAudioState();
                        onShowToast?.(t('common.delete'));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-beige-border bg-warm-white px-2 py-1 text-[11px] font-medium text-umber hover:border-[#EBC6BF] hover:bg-[#FBECE9] hover:text-[#9E3524] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t('common.delete')}
                    </button>
                  </div>
                </div>
                <audio src={audioUrl} controls className="h-10 w-full" />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleTranscribeWithSaaras}
                    disabled={Boolean(aiBusy)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs font-medium text-plum-ink transition-colors hover:border-lavender hover:bg-lavender-soft/50 disabled:opacity-60 cursor-pointer"
                  >
                    {aiBusy === 'saaras' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-lavender" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-lavender" />
                    )}
                    Transcribe Audio
                  </button>
                  <button
                    type="button"
                    onClick={handleAutoProcess}
                    disabled={Boolean(aiBusy)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-lavender px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-lavender-hover disabled:opacity-60 cursor-pointer"
                  >
                    {aiBusy === 'pipeline' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Transcribe &amp; Story
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bulbul narration & Mayura translation preview panel */}
          <div className="space-y-3 rounded-3xl border border-beige-border bg-warm-white p-5 shadow-xs">
            <p className="font-serif text-lg font-medium text-plum-ink">
              Voice Playback &amp; Translation
            </p>
            <button
              type="button"
              onClick={handleNarratePreview}
              disabled={Boolean(aiBusy)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-xs font-medium text-plum-ink transition-colors hover:border-lavender hover:bg-lavender-soft/50 disabled:opacity-60 cursor-pointer"
            >
              {aiBusy === 'narrate' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-lavender" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-lavender" />
              )}
              Read Story Aloud
            </button>
            {narratedPreviewUrl && (
              <audio src={narratedPreviewUrl} controls className="h-9 w-full" />
            )}

            <div className="flex items-center gap-2 pt-1">
              <select
                value={translateTarget}
                onChange={(e) => setTranslateTarget(e.target.value)}
                aria-label="Translate memory language"
                className="flex-1 rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink outline-none focus:border-lavender"
              >
                {SARVAM_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.code})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleTranslate}
                disabled={Boolean(aiBusy)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-lavender-border bg-lavender-soft px-3.5 py-2 text-xs font-medium text-plum-ink hover:bg-lavender-soft/80 disabled:opacity-60 cursor-pointer"
              >
                {aiBusy === 'translate' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-lavender" />
                ) : (
                  <Languages className="h-3.5 w-3.5 text-lavender" />
                )}
                Translate
              </button>
            </div>
            {translatedText && (
              <div className="whitespace-pre-wrap rounded-xl border border-lavender-border bg-lavender-soft/40 p-3 text-xs leading-relaxed text-plum-ink">
                {translatedText}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Memory details form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeSave();
          }}
          className="space-y-5 rounded-3xl border border-beige-border bg-warm-white p-6 shadow-xs sm:p-8 lg:col-span-7"
        >
          <h2 className="font-serif text-2xl font-medium text-plum-ink">Memory Details</h2>

          <div>
            <label htmlFor="rec-title" className="mb-1.5 block text-sm font-medium text-plum-ink">
              Memory Title
            </label>
            <input
              id="rec-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Diwali Evening at Dadi's Courtyard"
              className="w-full rounded-xl border border-beige-border bg-ivory px-4 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 outline-none focus:border-lavender focus:bg-warm-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rec-member" className="mb-1.5 block text-sm font-medium text-plum-ink">
                Family Member
              </label>
              <select
                id="rec-member"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-ivory px-4 py-2.5 text-sm text-plum-ink outline-none focus:border-lavender focus:bg-warm-white"
              >
                {members.length === 0 ? (
                  <option value="">No members yet — type a name beside</option>
                ) : (
                  members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relation})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="rec-custom-name" className="mb-1.5 block text-sm font-medium text-plum-ink">
                Or Custom Storyteller
              </label>
              <input
                id="rec-custom-name"
                type="text"
                value={customMemberName}
                onChange={(e) => setCustomMemberName(e.target.value)}
                placeholder="Optional storyteller name"
                className="w-full rounded-xl border border-beige-border bg-ivory px-4 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 outline-none focus:border-lavender focus:bg-warm-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="rec-category" className="mb-1.5 block text-sm font-medium text-plum-ink">
                Category
              </label>
              <select
                id="rec-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-sm text-plum-ink outline-none focus:border-lavender focus:bg-warm-white"
              >
                {MEMORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rec-date" className="mb-1.5 block text-sm font-medium text-plum-ink">
                Event Date
              </label>
              <input
                id="rec-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-sm tabular-nums text-plum-ink outline-none focus:border-lavender focus:bg-warm-white"
              />
            </div>

            <div>
              <label htmlFor="rec-lang" className="mb-1.5 block text-sm font-medium text-plum-ink">
                Language
              </label>
              <select
                id="rec-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-sm text-plum-ink outline-none focus:border-lavender focus:bg-warm-white"
              >
                {SARVAM_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.label}>
                    {l.label} ({l.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rec-location" className="mb-1.5 block text-sm font-medium text-plum-ink">
              Location
            </label>
            <input
              id="rec-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Jaipur, Rajasthan"
              className="w-full rounded-xl border border-beige-border bg-ivory px-4 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 outline-none focus:border-lavender focus:bg-warm-white"
            />
          </div>

          <div>
            <label htmlFor="rec-description" className="mb-1.5 block text-sm font-medium text-plum-ink">
              Short Story Description
            </label>
            <input
              id="rec-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A brief summary of what makes this memory special"
              className="w-full rounded-xl border border-beige-border bg-ivory px-4 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 outline-none focus:border-lavender focus:bg-warm-white"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="rec-notes" className="block text-sm font-medium text-plum-ink">
                Transcript / Written Memory
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleGenerateStory()}
                  disabled={Boolean(aiBusy)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-lavender hover:text-lavender-hover cursor-pointer"
                >
                  {aiBusy === 'story' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Generate Story (105B)
                </button>
                <button
                  type="button"
                  onClick={handleAnalyzeWithPrism}
                  disabled={Boolean(aiBusy)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-chestnut hover:text-plum-ink cursor-pointer"
                >
                  {aiBusy === 'prism' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Suggest Category
                </button>
              </div>
            </div>
            <textarea
              id="rec-notes"
              rows={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write the memory here, use voice typing, or transcribe recorded audio…"
              className="w-full resize-y rounded-xl border border-beige-border bg-ivory px-4 py-3 text-sm leading-relaxed text-plum-ink placeholder:text-taupe/70 outline-none focus:border-lavender focus:bg-warm-white"
            />
            {aiMessage && <p className="text-xs text-[#3F5C38]">{aiMessage}</p>}
            {aiError && <p className="text-xs text-[#8F2F20]">{aiError}</p>}

            {generatedStory && (
              <div className="space-y-1.5 rounded-2xl border border-lavender-border bg-lavender-soft/50 p-4">
                <p className="text-xs font-medium text-plum-ink">
                  Written Family Story (editable)
                </p>
                <textarea
                  rows={4}
                  value={generatedStory}
                  onChange={(e) => setGeneratedStory(e.target.value)}
                  className="w-full resize-y rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm leading-relaxed text-plum-ink outline-none focus:border-lavender"
                />
              </div>
            )}

            {prismSummary && (
              <dl className="grid gap-3 rounded-xl border border-beige-border bg-ivory p-3.5 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-taupe">Suggested Category</dt>
                  <dd className="mt-0.5 font-medium capitalize text-plum-ink">
                    {prismSummary.category || 'Unclassified'}
                  </dd>
                </div>
                <div>
                  <dt className="text-taupe">Sensitivity</dt>
                  <dd className="mt-0.5 font-medium capitalize text-plum-ink">
                    {prismSummary.sensitivity || 'Normal'}
                  </dd>
                </div>
                <div>
                  <dt className="text-taupe">Highlights</dt>
                  <dd className="mt-0.5 font-medium text-plum-ink">
                    {[
                      prismSummary.audioWorthy ? 'Good for narration' : null,
                      prismSummary.historicalDetail ? 'Historical detail' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Standard entry'}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {/* Photo picker */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-plum-ink">Cover Photograph</span>
              <div>
                <input
                  ref={uploadPhotoRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadPhotoRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-lavender hover:text-lavender-hover cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Photo
                </button>
              </div>
            </div>
            {photoUploadError && (
              <p className="mb-2 text-xs text-[#8F2F20]">{photoUploadError}</p>
            )}
            <div className="grid grid-cols-5 gap-2.5">
              {PHOTO_CHOICES.map((p) => {
                const selected = selectedPhoto === p.url;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setSelectedPhoto(p.url)}
                    title={p.label}
                    className={`relative aspect-square overflow-hidden rounded-xl border-2 transition-all cursor-pointer ${
                      selected ? 'border-lavender scale-[0.97]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={p.url}
                      alt={p.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    {selected && (
                      <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-lavender text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-beige-border bg-ivory p-4">
            <input
              type="checkbox"
              checked={hasRecordingConsent}
              onChange={(e) => setHasRecordingConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded accent-lavender"
            />
            <div>
              <span className="block text-sm font-medium text-plum-ink">
                Confirm recording &amp; AI processing consent
              </span>
              <span className="mt-0.5 block text-xs text-taupe">
                Confirm that the speaker agreed to preserve this recording and allow transcription or translation in your private family space.
              </span>
            </div>
          </label>

          {/* Optional time capsule */}
          <div className="space-y-3 rounded-2xl border border-beige-border bg-beige/40 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={isCapsule}
                onChange={(e) => setIsCapsule(e.target.checked)}
                className="mt-1 h-4 w-4 rounded accent-lavender"
              />
              <div>
                <span className="flex items-center gap-1.5 text-sm font-medium text-plum-ink">
                  <Clock className="h-3.5 w-3.5 text-lavender" />
                  Save as a Time Capsule
                </span>
                <span className="mt-0.5 block text-xs text-taupe">
                  Dedicate this memory to future generations and pick an unlock year.
                </span>
              </div>
            </label>
            {isCapsule && (
              <div className="grid gap-3 border-t border-beige-border pt-3 sm:grid-cols-2">
                <input
                  type="number"
                  min={new Date().getFullYear()}
                  max={2120}
                  value={unlockYear}
                  onChange={(e) => setUnlockYear(e.target.value)}
                  aria-label="Open year"
                  className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2 text-sm tabular-nums text-plum-ink outline-none focus:border-lavender"
                />
                <input
                  type="text"
                  value={dedicatedTo}
                  onChange={(e) => setDedicatedTo(e.target.value)}
                  placeholder="Dedicated to…"
                  aria-label="Dedicated to"
                  className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2 text-sm text-plum-ink placeholder:text-taupe/70 outline-none focus:border-lavender"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-[#EBC6BF] bg-[#FBECE9] px-3.5 py-2.5 text-xs text-[#8F2F20]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              {confirmClearDraft ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      clearAudioState();
                      setTitle('');
                      setDescription('');
                      setNotes('');
                      setGeneratedStory('');
                      setLocation('');
                      setDedicatedTo('');
                      setError('');
                      setAiError('');
                      setConfirmClearDraft(false);
                      onShowToast?.(t('common.delete'));
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#9E3524] px-3 py-2 text-xs font-medium text-white hover:bg-[#822B1D] transition-colors cursor-pointer"
                  >
                    {t('common.confirm')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDraft(false)}
                    className="rounded-xl border border-beige-border bg-warm-white px-3 py-2 text-xs font-medium text-umber hover:text-plum-ink transition-colors cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearDraft(true)}
                  disabled={
                    !audioUrl &&
                    !title.trim() &&
                    !description.trim() &&
                    !notes.trim() &&
                    !generatedStory.trim()
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-xs font-medium text-umber hover:border-[#EBC6BF] hover:bg-[#FBECE9] hover:text-[#9E3524] disabled:opacity-45 disabled:hover:border-beige-border disabled:hover:bg-ivory disabled:hover:text-umber transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('common.delete')}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenPreview}
                className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border bg-ivory px-4 py-2.5 text-sm font-medium text-plum-ink transition-colors hover:bg-beige cursor-pointer"
              >
                <Eye className="h-4 w-4 text-lavender" />
                Preview
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-lavender px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-lavender-hover disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? 'Saving…' : t('common.save')}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Saved Records List with Save & Delete actions */}
      {memories.length > 0 && (
        <section className="rounded-2xl border border-beige-border bg-warm-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-medium text-plum-ink">
              {t('dashboard.recentMemTitle')} ({memories.length})
            </h2>
            <Link
              to="/library"
              className="text-xs font-medium text-lavender hover:text-lavender-hover"
            >
              {t('dashboard.viewAllShort')}
            </Link>
          </div>
          <ul className="divide-y divide-beige">
            {memories.slice(0, 8).map((memory) => {
              const isConfirming = confirmDeleteId === memory.id;
              return (
                <li
                  key={memory.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                >
                  <Link
                    to={`/memories/${encodeURIComponent(memory.id)}`}
                    className="min-w-0 flex-1 group"
                  >
                    <p className="truncate font-serif text-base font-medium text-plum-ink group-hover:text-lavender">
                      {memory.title}
                    </p>
                    <p className="truncate text-xs text-taupe">
                      {[memory.memberName, memory.date || memory.year, memory.category]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </Link>
                  <div className="flex items-center gap-2 shrink-0">
                    {onToggleBookmark && (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleBookmark(memory.id);
                          onShowToast?.(
                            memory.isBookmarked
                              ? t('common.unsavedNotice')
                              : t('common.savedNotice')
                          );
                        }}
                        aria-pressed={Boolean(memory.isBookmarked)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          memory.isBookmarked
                            ? 'border-lavender-border bg-lavender-soft text-lavender'
                            : 'border-beige-border bg-ivory text-umber hover:border-lavender-border hover:text-plum-ink'
                        }`}
                      >
                        <Bookmark
                          className="h-3.5 w-3.5"
                          fill={memory.isBookmarked ? 'currentColor' : 'none'}
                        />
                        {memory.isBookmarked ? t('common.saved') : t('common.save')}
                      </button>
                    )}
                    {onDeleteMemory && (
                      isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMemory(memory.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg bg-[#9E3524] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#822B1D] transition-colors cursor-pointer"
                          >
                            {t('common.confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-beige-border bg-warm-white px-2.5 py-1.5 text-xs font-medium text-umber hover:text-plum-ink transition-colors cursor-pointer"
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(memory.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-xs font-medium text-umber hover:border-[#EBC6BF] hover:bg-[#FBECE9] hover:text-[#9E3524] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {t('common.delete')}
                        </button>
                      )
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <MemoryPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onConfirmSave={executeSave}
        saving={saving}
        preview={{
          title: title.trim(),
          description: description.trim(),
          memberName: storytellerName,
          category,
          eventDate,
          location: location.trim(),
          language,
          audioUrl,
          audioFileName,
          durationSec: elapsedSec,
          transcript: notes.trim(),
          storyText: generatedStory.trim(),
          photoUrl: selectedPhoto,
          narratedAudioUrl: narratedPreviewUrl,
          backendConnected: backendSignedIn,
        }}
      />
    </div>
  );
}

export default RecordMemory;
