import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Heart,
  HelpCircle,
  Languages,
  Layers,
  Loader2,
  MessageSquareQuote,
  Pause,
  Pencil,
  Play,
  Plus,
  Quote,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { Button } from '../components/Button';
import { MemoryCard } from '../components/MemoryCard';
import { SaveDeleteBar } from '../components/SaveDeleteBar';
import {
  findRelatedMemories,
  getMemoryFullText,
} from '../components/library/libraryUtils';
import { isPdfFile } from '../components/gallery/galleryUtils';
import { formatDuration, MEMORY_CATEGORIES } from '../data/memories';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { isBackendMemoryId, mapBackendMemoryToLocal } from '../utils/memoryMapper';
import {
  BULBUL_SPEAKERS,
  formatPrismSummary,
  languageLabelToCode,
  SARVAM_LANGUAGES,
} from '../utils/sarvamHelpers';

const WAVE_BARS = [
  0.35, 0.6, 0.45, 0.85, 0.68, 0.92, 0.5, 0.78, 0.58, 0.88, 0.62, 0.4,
  0.76, 0.95, 0.52, 0.7, 0.42, 0.86, 0.64, 0.48, 0.8, 0.58, 0.9, 0.46,
];

function normalizeTranscriptLines(raw) {
  if (!raw) return [];
  if (typeof raw === 'string') {
    return raw
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text, idx) => ({ time: `Line ${idx + 1}`, speaker: '', text }));
  }
  if (Array.isArray(raw)) {
    return raw.map((item, idx) =>
      typeof item === 'string'
        ? { time: `Line ${idx + 1}`, speaker: '', text: item }
        : {
            time: item.time || `Line ${idx + 1}`,
            speaker: item.speaker || '',
            text: item.text || '',
          }
    );
  }
  return [];
}

export function MemoryDetails({
  memories = [],
  photos = [],
  onToggleFavorite,
  onToggleBookmark,
  onRecordPlay,
  onUpdateMemory,
  onDeleteMemory,
  onShowToast,
}) {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const localMemory = memories.find((m) => m.id === id);
  const [remoteMemory, setRemoteMemory] = useState(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState('');
  const backendSignedIn = hasAccessToken();

  useEffect(() => {
    let active = true;
    if (!backendSignedIn || !isBackendMemoryId(id)) {
      setRemoteMemory(null);
      setRemoteError('');
      return () => {
        active = false;
      };
    }
    setLoadingRemote(true);
    setRemoteError('');
    sarvamApi.getMemory(id).then((res) => {
      if (!active) return;
      setLoadingRemote(false);
      if (res.ok && res.data) {
        setRemoteMemory(mapBackendMemoryToLocal(res.data, localMemory?.imageUrl));
      } else if (!localMemory) {
        setRemoteError(res.error || 'Could not load this memory right now.');
      }
    });
    return () => {
      active = false;
    };
  }, [id, backendSignedIn]);

  const memory = remoteMemory || localMemory;

  const [tab, setTab] = useState('story');
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [realDuration, setRealDuration] = useState(0);
  const timerRef = useRef(null);
  const audioElRef = useRef(null);

  // Edit mode state
  const [editing, setEditing] = useState(searchParams.get('edit') === '1');
  const [draft, setDraft] = useState({
    title: '',
    location: '',
    year: '',
    category: 'Childhood',
    language: 'Hindi',
    description: '',
    storyText: '',
  });

  // Editable transcript state
  const [editingTranscript, setEditingTranscript] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState([]);

  // Sarvam AI core tools
  const [aiBusy, setAiBusy] = useState(''); // '' | 'story' | 'summary' | 'chapters' | 'highlights' | 'gaps'
  const [storyError, setStoryError] = useState('');

  const [narrationUrl, setNarrationUrl] = useState('');
  const [narrationSpeaker, setNarrationSpeaker] = useState('');
  const [narrationLang, setNarrationLang] = useState('hi-IN');
  const [narrationLoading, setNarrationLoading] = useState(false);
  const [narrationError, setNarrationError] = useState('');

  const [translateTarget, setTranslateTarget] = useState('en-IN');
  const [translateModel, setTranslateModel] = useState('mayura:v1');
  const [translatedText, setTranslatedText] = useState('');
  const [translateLoading, setTranslateLoading] = useState(false);
  const [translateError, setTranslateError] = useState('');

  const [prismLoading, setPrismLoading] = useState(false);
  const [prismResult, setPrismResult] = useState(null);
  const [prismError, setPrismError] = useState('');

  // Single-memory Source-Based Q&A
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaAnswer, setQaAnswer] = useState('');
  const [qaError, setQaError] = useState('');
  const [qaLoading, setQaLoading] = useState(false);

  // Content Studio (consent-gated voice cloning & dubbing)
  const [showStudio, setShowStudio] = useState(false);
  const [studioConsent, setStudioConsent] = useState(false);
  const [studioSubject, setStudioSubject] = useState('');
  const [studioVoices, setStudioVoices] = useState(null);
  const [studioVoiceId, setStudioVoiceId] = useState('');
  const [studioBusy, setStudioBusy] = useState(false);
  const [studioError, setStudioError] = useState('');
  const [studioAudioUrl, setStudioAudioUrl] = useState('');
  const [dubTarget, setDubTarget] = useState('hi-IN');
  const [dubJob, setDubJob] = useState(null);

  useEffect(() => {
    setIsPlaying(false);
    setElapsed(0);
    setRealDuration(0);
    setTab('story');
    setEditingTranscript(false);
    setNarrationUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setStudioAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setNarrationError('');
    setTranslatedText('');
    setTranslateError('');
    setPrismResult(memory?.prismClassification || null);
    setPrismError('');
    setStoryError('');
    setStudioError('');
    setDubJob(null);
    setQaQuestion('');
    setQaAnswer('');
    setQaError('');
    if (memory) {
      setNarrationLang(languageLabelToCode(memory.language));
      setStudioSubject(memory.memberName || '');
      setDraft({
        title: memory.title || '',
        location: memory.location || '',
        year: String(memory.year || ''),
        category: memory.category || 'Childhood',
        language: memory.language || 'Hindi',
        description: memory.aiSummary || memory.description || '',
        storyText: Array.isArray(memory.story) ? memory.story.join('\n\n') : String(memory.story || ''),
      });
      setTranscriptDraft(normalizeTranscriptLines(memory.transcript));
    }
    setEditing(searchParams.get('edit') === '1');
  }, [id]);

  const realAudioSrc = memory?.originalAudioUrl || memory?.audioUrl || '';

  useEffect(() => {
    if (realAudioSrc) return undefined;
    if (!isPlaying) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return undefined;
    }
    const maxSec = Math.max(memory?.durationSec || 60, 30);
    timerRef.current = window.setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= maxSec) {
          setIsPlaying(false);
          return maxSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [isPlaying, memory?.durationSec, realAudioSrc]);

  const related = useMemo(
    () => findRelatedMemories(memory, memories, 3),
    [memory, memories]
  );

  if (loadingRemote && !memory) {
    return (
      <div className="card-heirloom rounded-2xl p-12 flex items-center justify-center gap-2 text-sm text-taupe">
        <Loader2 className="w-4 h-4 animate-spin text-lavender" />
        Loading memory…
      </div>
    );
  }

  if (!memory) {
    return (
      <div className="card-heirloom rounded-2xl p-12 text-center">
        <h1 className="font-serif text-2xl text-espresso">Memory not found</h1>
        <p className="text-sm text-umber mt-2">
          {remoteError || 'This memory may have been removed or moved from your library.'}
        </p>
        <Button to="/library" variant="primary" size="md" className="mt-5">
          Return to Library
        </Button>
      </div>
    );
  }

  const maxDuration = realAudioSrc && realDuration > 0
    ? realDuration
    : Math.max(memory.durationSec || 60, 30);
  const progress = maxDuration > 0 ? Math.min(1, elapsed / maxDuration) : 0;
  const linkedPhotos = photos.filter((p) => p.linkedMemoryId === memory.id);
  const savedTranslations = memory.translations || {};
  const transcriptLines = normalizeTranscriptLines(memory.transcript);
  const chapters = Array.isArray(memory.chapters) ? memory.chapters : [];
  const highlights = memory.highlights || null;
  const storyGaps = memory.storyGaps || null;

  const memoryTextForAi = getMemoryFullText(memory);
  const langCode = languageLabelToCode(memory.language);

  const handleToggleAudio = () => {
    if (realAudioSrc && audioElRef.current) {
      if (isPlaying) {
        audioElRef.current.pause();
        setIsPlaying(false);
      } else {
        audioElRef.current.play().catch(() => {});
        setIsPlaying(true);
        onRecordPlay?.(memory.id);
      }
      return;
    }
    setIsPlaying((prev) => {
      if (!prev) onRecordPlay?.(memory.id);
      return !prev;
    });
  };

  const handleSeek = (ratio) => {
    const target = Math.max(0, Math.min(maxDuration, ratio * maxDuration));
    setElapsed(Math.round(target));
    if (realAudioSrc && audioElRef.current) {
      audioElRef.current.currentTime = target;
    }
  };

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    onShowToast?.('Memory link copied');
  };

  const handleDownloadText = () => {
    const lines = [
      memory.title,
      `${memory.date || memory.year || ''} · ${memory.location || ''} · ${memory.language || ''}`,
      `Storyteller: ${memory.memberName || 'Family member'}`,
      '',
      '--- SUMMARY ---',
      memory.aiSummary || memory.description || '',
      '',
      '--- WRITTEN STORY ---',
      Array.isArray(memory.story) ? memory.story.join('\n\n') : String(memory.story || ''),
      '',
      '--- TRANSCRIPT ---',
      ...transcriptLines.map((l) => `${l.time} ${l.speaker ? `(${l.speaker}) ` : ''}${l.text}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(memory.title || 'family-memory').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast?.('Keepsake downloaded');
  };

  const handleToggleFavorite = async (memoryId = memory.id) => {
    const targetMemory =
      memoryId === memory.id ? memory : memories.find((item) => item.id === memoryId);
    if (backendSignedIn && isBackendMemoryId(memoryId)) {
      const result = await sarvamApi.updateMemory(memoryId, {
        is_favorite: !targetMemory?.isFavorite,
      });
      if (!result.ok || !result.data) {
        setStoryError(result.error || 'Could not update this favorite.');
        return;
      }
      const updated = mapBackendMemoryToLocal(
        result.data,
        targetMemory?.imageUrl || memory.imageUrl
      );
      if (memoryId === memory.id) setRemoteMemory(updated);
      onUpdateMemory?.(memoryId, { isFavorite: updated.isFavorite });
      setStoryError('');
      return;
    }
    onToggleFavorite?.(memoryId);
  };

  const handleDelete = async () => {
    if (backendSignedIn && isBackendMemoryId(memory.id)) {
      const res = await sarvamApi.deleteMemory(memory.id);
      if (!res.ok) {
        setStoryError(res.error || 'Could not delete this memory right now.');
        return;
      }
    }
    onDeleteMemory?.(memory.id);
    onShowToast?.('Memory deleted');
    navigate('/library');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (draft.title.trim().length < 2) {
      setStoryError('Please provide a title before saving.');
      return;
    }
    const nextParagraphs = draft.storyText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
    const nextYear = parseInt(draft.year, 10) || memory.year;

    if (backendSignedIn && isBackendMemoryId(memory.id)) {
      setStoryError('');
      const res = await sarvamApi.updateMemory(memory.id, {
        title: draft.title.trim(),
        location: draft.location.trim() || null,
        category: draft.category,
        language: languageLabelToCode(draft.language),
        description: draft.description.trim() || null,
        generated_story: draft.storyText.trim() || null,
      });
      if (!res.ok || !res.data) {
        setStoryError(res.error || 'Could not update this memory right now.');
        return;
      }
      setRemoteMemory(mapBackendMemoryToLocal(res.data, memory.imageUrl));
    }

    onUpdateMemory?.(memory.id, {
      title: draft.title.trim(),
      location: draft.location.trim() || 'Family Home',
      year: nextYear,
      category: draft.category,
      language: draft.language,
      description: draft.description.trim(),
      aiSummary: draft.description.trim(),
      story: nextParagraphs,
    });
    setEditing(false);
    setSearchParams({});
    onShowToast?.('Memory updated');
  };

  const handleSaveTranscript = async () => {
    const cleaned = transcriptDraft
      .map((line, idx) => ({
        time: (line.time || `Line ${idx + 1}`).trim(),
        speaker: (line.speaker || memory.memberName || '').trim(),
        text: (line.text || '').trim(),
      }))
      .filter((line) => line.text);

    if (backendSignedIn && isBackendMemoryId(memory.id)) {
      const joinedText = cleaned.map((line) => line.text).join('\n');
      const res = await sarvamApi.updateMemory(memory.id, {
        transcript: joinedText || null,
      });
      if (!res.ok || !res.data) {
        setStoryError(res.error || 'Could not save transcript right now.');
        return;
      }
      setRemoteMemory(mapBackendMemoryToLocal(res.data, memory.imageUrl));
    }

    onUpdateMemory?.(memory.id, { transcript: cleaned });
    setEditingTranscript(false);
    onShowToast?.('Transcript saved separately from original recording');
  };

  const handleCraftStory = async () => {
    if (memoryTextForAi.length < 5) {
      setStoryError('Add transcript notes or a description first.');
      return;
    }
    setStoryError('');
    setAiBusy('story');
    const res = await sarvamApi.generateStoryFromText({
      transcript: memoryTextForAi,
      title: memory.title,
      memberName: memory.memberName,
      languageCode: langCode,
    });
    setAiBusy('');
    if (!res.ok || !res.data?.content) {
      setStoryError(res.error || 'Could not generate a story right now.');
      return;
    }
    const paragraphs = res.data.content
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
    onUpdateMemory?.(memory.id, { story: paragraphs });
    onShowToast?.('Written story refreshed');
  };

  const handleSummarize = async () => {
    if (memoryTextForAi.length < 5) {
      setStoryError('Add story text before generating a summary.');
      return;
    }
    setStoryError('');
    setAiBusy('summary');
    const res = await sarvamApi.summarizeMemoryText({
      text: memoryTextForAi,
      title: memory.title,
      languageCode: langCode,
    });
    setAiBusy('');
    if (!res.ok || !res.data?.content) {
      setStoryError(res.error || 'Could not generate a summary right now.');
      return;
    }
    onUpdateMemory?.(memory.id, {
      aiSummary: res.data.content.trim(),
      description: res.data.content.trim(),
    });
    onShowToast?.('Summary saved');
  };

  const handleGenerateChapters = async () => {
    if (memoryTextForAi.length < 10) {
      setStoryError('Add more story or transcript text before generating chapters.');
      return;
    }
    setStoryError('');
    setAiBusy('chapters');
    const res = await sarvamApi.generateStoryChapters({
      text: memoryTextForAi,
      title: memory.title,
      duration_sec: Math.round(memory.durationSec || 0),
      language_code: langCode,
    });
    setAiBusy('');
    if (!res.ok || !res.data) {
      setStoryError(res.error || 'Could not generate story chapters.');
      return;
    }
    onUpdateMemory?.(memory.id, { chapters: res.data.chapters || [] });
    setTab('chapters');
    onShowToast?.('Story chapters generated');
  };

  const handleExtractHighlights = async () => {
    if (memoryTextForAi.length < 10) {
      setStoryError('Add story or transcript text before extracting highlights.');
      return;
    }
    setStoryError('');
    setAiBusy('highlights');
    const res = await sarvamApi.extractMemoryHighlights({
      text: memoryTextForAi,
      title: memory.title,
      language_code: langCode,
    });
    setAiBusy('');
    if (!res.ok || !res.data) {
      setStoryError(res.error || 'Could not extract memory highlights.');
      return;
    }
    onUpdateMemory?.(memory.id, { highlights: res.data });
    setTab('highlights');
    onShowToast?.('Highlights and mentions extracted');
  };

  const handleDetectGaps = async () => {
    setStoryError('');
    setAiBusy('gaps');
    const res = await sarvamApi.detectStoryGaps({
      text: memoryTextForAi,
      title: memory.title,
      metadata_note: `Storyteller: ${memory.memberName || 'Unknown'} | Year: ${memory.year || 'Unknown'} | Place: ${memory.location || 'Unknown'}`,
      language_code: langCode,
    });
    setAiBusy('');
    if (!res.ok || !res.data) {
      setStoryError(res.error || 'Could not run Story Gap Detector.');
      return;
    }
    onUpdateMemory?.(memory.id, { storyGaps: res.data });
    setTab('qa');
    onShowToast?.('Suggested follow-up questions ready');
  };

  const handleAskMemory = async (e) => {
    e.preventDefault();
    if (!qaQuestion.trim()) return;
    setQaError('');
    setQaAnswer('');
    setQaLoading(true);
    const res = await sarvamApi.askSingleMemory({
      title: memory.title,
      member_name: memory.memberName || '',
      memory_date: String(memory.date || memory.year || ''),
      location: memory.location || '',
      text: memoryTextForAi,
      question: qaQuestion.trim(),
    });
    setQaLoading(false);
    if (res.ok && res.data?.answer) {
      setQaAnswer(res.data.answer);
    } else {
      setQaError(
        res.error || 'Questions about this story are unavailable right now.'
      );
    }
  };

  const handleBulbulNarrate = async () => {
    if (!memoryTextForAi) {
      setNarrationError('Add a story or transcript before generating narration.');
      return;
    }
    setNarrationError('');
    setNarrationLoading(true);
    const res = await sarvamApi.speakText(
      memoryTextForAi.slice(0, 2000),
      narrationLang,
      narrationSpeaker || undefined
    );
    setNarrationLoading(false);
    if (!res.ok || !res.data) {
      setNarrationError(res.error || 'Could not generate voice narration.');
      return;
    }
    if (narrationUrl) URL.revokeObjectURL(narrationUrl);
    setNarrationUrl(URL.createObjectURL(res.data));
    onRecordPlay?.(memory.id);
    onShowToast?.('Voice narration ready');
  };

  const handleTranslate = async () => {
    if (!memoryTextForAi) {
      setTranslateError('Add a story or transcript before translating.');
      return;
    }
    setTranslateError('');
    setTranslateLoading(true);
    const limit = translateModel === 'sarvam-translate:v1' ? 2000 : 1000;
    const res =
      backendSignedIn && isBackendMemoryId(memory.id)
        ? await sarvamApi.translateMemory(
            memory.id,
            translateTarget,
            langCode,
            translateModel,
            Boolean(Array.isArray(memory.story) && memory.story.length > 0)
          )
        : await sarvamApi.translateText(
            memoryTextForAi.slice(0, limit),
            'auto',
            translateTarget,
            translateModel
          );
    setTranslateLoading(false);
    if (!res.ok || !res.data) {
      setTranslateError(res.error || 'Translation request failed.');
      return;
    }
    const output = res.data.translated_text || res.data.content_text || '';
    if (!output) {
      setTranslateError('Translation service returned empty text.');
      return;
    }
    setTranslatedText(output);
    onUpdateMemory?.(memory.id, (prev) => ({
      translations: {
        ...(prev.translations || {}),
        [translateTarget]: {
          text: output,
          model: translateModel,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
    onShowToast?.('Translation saved separately');
  };

  const handlePrismCheck = async () => {
    if (memoryTextForAi.length < 5) {
      setPrismError('Add a short story or description first.');
      return;
    }
    setPrismError('');
    setPrismLoading(true);
    const res = await sarvamApi.classifyText(memoryTextForAi);
    setPrismLoading(false);
    if (!res.ok || !res.data) {
      setPrismError(res.error || 'Could not suggest a category right now.');
      return;
    }
    setPrismResult(res.data);
    const summary = formatPrismSummary(res.data);
    onUpdateMemory?.(memory.id, (prev) => ({
      prismClassification: res.data,
      aiCategory: summary?.category
        ? summary.category.charAt(0).toUpperCase() + summary.category.slice(1)
        : prev.aiCategory,
      sensitivityLevel: summary?.sensitivity || prev.sensitivityLevel,
      tags: Array.from(new Set([...(prev.tags || []), ...(summary?.tags || [])])),
    }));
    onShowToast?.('Memory categorized');
  };

  const handleLoadVoices = async () => {
    setStudioError('');
    setStudioBusy(true);
    const res = await sarvamApi.listVoices();
    setStudioBusy(false);
    if (!res.ok) {
      setStudioError(res.error || 'Could not load cloned voices.');
      return;
    }
    const list = Array.isArray(res.data?.voices)
      ? res.data.voices
      : Array.isArray(res.data)
        ? res.data
        : [];
    setStudioVoices(list);
    if (list[0]?.voice_id || list[0]?.id) {
      setStudioVoiceId(list[0].voice_id || list[0].id);
    }
  };

  const handleCloneSpeak = async () => {
    if (!studioConsent) {
      setStudioError('Confirm explicit family-member consent before synthesizing a cloned voice.');
      return;
    }
    if (!studioVoiceId.trim()) {
      setStudioError('Load and select a saved voice profile first.');
      return;
    }
    setStudioError('');
    setStudioBusy(true);
    const res = await sarvamApi.cloneSpeech({
      voice_id: studioVoiceId.trim(),
      text: memoryTextForAi.slice(0, 1500),
      language_code: narrationLang,
      consent_granted: true,
      subject_name: studioSubject.trim() || memory.memberName,
    });
    setStudioBusy(false);
    if (!res.ok || !res.data) {
      setStudioError(res.error || 'Voice cloning narration failed.');
      return;
    }
    if (studioAudioUrl) URL.revokeObjectURL(studioAudioUrl);
    setStudioAudioUrl(URL.createObjectURL(res.data));
    onShowToast?.('Cloned voice narration ready');
  };

  const handleCreateDubJob = async () => {
    if (!studioConsent) {
      setStudioError('Confirm explicit consent before starting a dubbing job.');
      return;
    }
    setStudioError('');
    setStudioBusy(true);
    const res = await sarvamApi.createDubbingJob({
      source_language_code: langCode,
      target_language_codes: [dubTarget],
      consent_granted: true,
      subject_name: studioSubject.trim() || memory.memberName,
    });
    setStudioBusy(false);
    if (!res.ok || !res.data) {
      setStudioError(res.error || 'Could not create dubbing job.');
      return;
    }
    setDubJob(res.data);
    onShowToast?.('Content Studio dubbing job created');
  };

  const prismSummary = formatPrismSummary(prismResult || memory.prismClassification);
  const activeSavedTranslation = savedTranslations[translateTarget];

  return (
    <div className="space-y-8 pb-12">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/library"
          className="inline-flex items-center gap-2 text-sm text-umber hover:text-espresso transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Library
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-warm-white border border-sand-border text-umber hover:border-sand-strong cursor-pointer"
          >
            {editing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
            {editing ? 'Cancel Edit' : 'Edit'}
          </button>
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(memory.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                memory.isBookmarked
                  ? 'bg-parchment border-chestnut/40 text-chestnut'
                  : 'bg-warm-white border-sand-border text-umber hover:border-sand-strong'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" fill={memory.isBookmarked ? 'currentColor' : 'none'} />
              {memory.isBookmarked ? 'Bookmarked' : 'Bookmark'}
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleFavorite}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              memory.isFavorite
                ? 'bg-apricot border-sienna/40 text-sienna'
                : 'bg-warm-white border-sand-border text-umber hover:border-sand-strong'
            }`}
          >
            <Heart className="w-3.5 h-3.5" fill={memory.isFavorite ? 'currentColor' : 'none'} />
            {memory.isFavorite ? 'Favorited' : 'Favorite'}
          </button>
          <button
            type="button"
            onClick={handleDownloadText}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-warm-white border border-sand-border text-umber hover:border-sand-strong cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-warm-white border border-sand-border text-umber hover:border-sand-strong cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>
          <SaveDeleteBar
            saved={Boolean(memory.isBookmarked)}
            onSave={() => onToggleBookmark?.(memory.id)}
            onDelete={handleDelete}
          />
        </div>
      </div>

      {/* Inline Edit Memory Panel */}
      {editing && (
        <form onSubmit={handleSaveEdit} className="card-heirloom rounded-3xl p-6 sm:p-8 space-y-4">
          <h2 className="font-serif text-2xl text-espresso font-medium">Edit Memory</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ed-title" className="block text-xs font-medium text-espresso mb-1">
                Title
              </label>
              <input
                id="ed-title"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso outline-none focus:border-sienna"
              />
            </div>
            <div>
              <label htmlFor="ed-loc" className="block text-xs font-medium text-espresso mb-1">
                Location
              </label>
              <input
                id="ed-loc"
                type="text"
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso outline-none focus:border-sienna"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ed-year" className="block text-xs font-medium text-espresso mb-1">
                Year
              </label>
              <input
                id="ed-year"
                type="number"
                value={draft.year}
                onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso tabular-nums outline-none focus:border-sienna"
              />
            </div>
            <div>
              <label htmlFor="ed-cat" className="block text-xs font-medium text-espresso mb-1">
                Category
              </label>
              <select
                id="ed-cat"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso outline-none focus:border-sienna"
              >
                {MEMORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ed-lang" className="block text-xs font-medium text-espresso mb-1">
                Language
              </label>
              <select
                id="ed-lang"
                value={draft.language}
                onChange={(e) => setDraft({ ...draft, language: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso outline-none focus:border-sienna"
              >
                {SARVAM_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.label}>{l.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="ed-desc" className="block text-xs font-medium text-espresso mb-1">
              AI Summary / Short Description
            </label>
            <textarea
              id="ed-desc"
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso outline-none focus:border-sienna resize-none"
            />
          </div>
          <div>
            <label htmlFor="ed-story" className="block text-xs font-medium text-espresso mb-1">
              Written Story
            </label>
            <textarea
              id="ed-story"
              rows={5}
              value={draft.storyText}
              onChange={(e) => setDraft({ ...draft, storyText: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso leading-relaxed outline-none focus:border-sienna resize-y"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <Button variant="subtle" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Changes
            </Button>
          </div>
        </form>
      )}

      <article className="card-heirloom rounded-3xl overflow-hidden">
        {memory.imageUrl && (
          <figure className="bg-parchment border-b border-sand-border">
            <img
              src={memory.imageUrl}
              alt={memory.title}
              referrerPolicy="no-referrer"
              className="aspect-[16/9] max-h-[460px] w-full object-cover"
            />
            {memory.imageCaption && (
              <figcaption className="px-6 sm:px-10 py-3 text-xs font-serif italic text-taupe">
                {memory.imageCaption}
              </figcaption>
            )}
          </figure>
        )}

        <div className="p-6 sm:p-10 lg:p-12 space-y-8">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-taupe mb-3">
              <span className="tabular-nums font-medium text-umber">{memory.date || memory.year}</span>
              <span aria-hidden="true">·</span>
              <span>{memory.aiCategory || memory.category}</span>
              <span aria-hidden="true">·</span>
              <span>{memory.language}</span>
              <span aria-hidden="true">·</span>
              <span>{memory.location}</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-espresso font-medium leading-[1.12]">
              {memory.title}
            </h1>
          </div>

          {/* Original Recording & Interactive Waveform */}
          {(memory.hasAudio || realAudioSrc) && (
            <div className="rounded-2xl bg-parchment border border-sand-border p-5 sm:p-6">
              {realAudioSrc && (
                <audio
                  ref={audioElRef}
                  src={realAudioSrc}
                  onLoadedMetadata={(e) => setRealDuration(e.currentTarget.duration || 0)}
                  onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime || 0)}
                  onEnded={() => setIsPlaying(false)}
                  className="hidden"
                />
              )}
              <div className="flex items-center gap-2 text-sm text-umber mb-4">
                <Volume2 className="w-4 h-4 text-sienna" />
                <span className="font-medium">Original Voice Recording</span>
                <span aria-hidden="true" className="text-sand-strong">·</span>
                <span className="text-taupe">{memory.memberName}</span>
                <span className="ml-auto text-[11px] text-taupe">Kept separate from AI narration</span>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  aria-label={isPlaying ? 'Pause recording' : 'Play recording'}
                  className="h-12 w-12 rounded-full bg-chestnut text-warm-white hover:bg-chestnut-hover flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1 h-11">
                    {WAVE_BARS.map((h, i) => {
                      const ratio = i / WAVE_BARS.length;
                      return (
                        <button
                          key={i}
                          type="button"
                          aria-label={`Jump to ${Math.round(ratio * 100)}%`}
                          onClick={() => handleSeek(ratio)}
                          className={`flex-1 rounded-full transition-colors cursor-pointer ${
                            ratio <= progress ? 'bg-sienna' : 'bg-sand-strong/70 hover:bg-taupe/60'
                          }`}
                          style={{ height: `${Math.round(h * 100)}%` }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-xs text-taupe tabular-nums mt-2">
                    <span>{formatDuration(Math.floor(elapsed))}</span>
                    <span>{formatDuration(Math.floor(maxDuration))}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Main Workspace Grid */}
          <div className="grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-8 space-y-6">
              {/* Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-parchment border border-sand-border">
                {[
                  { id: 'story', label: 'Story' },
                  { id: 'transcript', label: `Transcript (${transcriptLines.length})` },
                  { id: 'chapters', label: `Chapters (${chapters.length})` },
                  { id: 'highlights', label: 'Highlights' },
                  { id: 'translate', label: 'Translate' },
                  { id: 'qa', label: 'Ask & Gaps' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                      tab === item.id ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber hover:text-espresso'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Sarvam 105B Quick Action Strip */}
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={handleCraftStory}
                  disabled={Boolean(aiBusy)}
                  className="inline-flex items-center gap-1 font-medium text-chestnut hover:text-sienna cursor-pointer disabled:opacity-50"
                >
                  {aiBusy === 'story' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Craft Story
                </button>
                <button
                  type="button"
                  onClick={handleSummarize}
                  disabled={Boolean(aiBusy)}
                  className="inline-flex items-center gap-1 font-medium text-chestnut hover:text-sienna cursor-pointer disabled:opacity-50"
                >
                  {aiBusy === 'summary' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Summarize
                </button>
                <button
                  type="button"
                  onClick={handleGenerateChapters}
                  disabled={Boolean(aiBusy)}
                  className="inline-flex items-center gap-1 font-medium text-chestnut hover:text-sienna cursor-pointer disabled:opacity-50"
                >
                  {aiBusy === 'chapters' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                  Chapters
                </button>
                <button
                  type="button"
                  onClick={handleExtractHighlights}
                  disabled={Boolean(aiBusy)}
                  className="inline-flex items-center gap-1 font-medium text-chestnut hover:text-sienna cursor-pointer disabled:opacity-50"
                >
                  {aiBusy === 'highlights' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Quote className="w-3.5 h-3.5" />}
                  Highlights
                </button>
                <button
                  type="button"
                  onClick={handleDetectGaps}
                  disabled={Boolean(aiBusy)}
                  className="inline-flex items-center gap-1 font-medium text-chestnut hover:text-sienna cursor-pointer disabled:opacity-50"
                >
                  {aiBusy === 'gaps' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HelpCircle className="w-3.5 h-3.5" />}
                  Story Gaps
                </button>
              </div>

              {storyError && (
                <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
                  {storyError}
                </p>
              )}

              {/* TAB: WRITTEN STORY */}
              {tab === 'story' && (
                <div className="space-y-5 max-w-[66ch] text-base text-espresso/90 leading-[1.8]">
                  {(Array.isArray(memory.story) && memory.story.length > 0
                    ? memory.story
                    : memory.description
                      ? [memory.description]
                      : []
                  ).map((para, i) => (
                    <p key={i} className={i === 0 ? 'story-dropcap' : ''}>
                      {para}
                    </p>
                  ))}
                  {(memory.aiSummary || memory.description) && (
                    <blockquote className="my-7 py-5 border-y border-sand-border font-serif italic text-xl text-chestnut leading-relaxed">
                      {memory.aiSummary || memory.description}
                    </blockquote>
                  )}
                </div>
              )}

              {/* TAB: EDITABLE TRANSCRIPT */}
              {tab === 'transcript' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-taupe">
                      Edit the transcript cleanly without altering the original recording.
                    </p>
                    {!editingTranscript ? (
                      <button
                        type="button"
                        onClick={() => {
                          setTranscriptDraft(
                            transcriptLines.length
                              ? transcriptLines
                              : [{ time: 'Line 1', speaker: memory.memberName || '', text: '' }]
                          );
                          setEditingTranscript(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sienna hover:underline cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit Transcript
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingTranscript(false)}
                          className="text-xs text-taupe hover:text-espresso cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveTranscript}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-chestnut text-warm-white text-xs font-medium cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Save
                        </button>
                      </div>
                    )}
                  </div>

                  {editingTranscript ? (
                    <div className="space-y-3">
                      {transcriptDraft.map((line, idx) => (
                        <div key={idx} className="grid grid-cols-[72px_1fr_auto] gap-2 items-start">
                          <input
                            type="text"
                            value={line.time}
                            onChange={(e) =>
                              setTranscriptDraft((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, time: e.target.value } : it))
                              )
                            }
                            className="px-2 py-2 rounded-lg bg-cream border border-sand-strong text-xs text-espresso"
                          />
                          <textarea
                            rows={2}
                            value={line.text}
                            onChange={(e) =>
                              setTranscriptDraft((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, text: e.target.value } : it))
                              )
                            }
                            className="px-3 py-2 rounded-lg bg-cream border border-sand-strong text-sm text-espresso resize-y"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setTranscriptDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-2 text-taupe hover:text-[#9E3524] cursor-pointer"
                            aria-label="Remove transcript line"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setTranscriptDraft((prev) => [
                            ...prev,
                            { time: `Line ${prev.length + 1}`, speaker: memory.memberName || '', text: '' },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-chestnut hover:text-sienna cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Line
                      </button>
                    </div>
                  ) : transcriptLines.length === 0 ? (
                    <p className="text-sm text-taupe">
                      No voice transcript is attached yet. Click &ldquo;Edit Transcript&rdquo; to add spoken notes.
                    </p>
                  ) : (
                    <div className="divide-y divide-sand-border/80">
                      {transcriptLines.map((line, idx) => (
                        <div key={idx} className="py-4 first:pt-0 grid grid-cols-[64px_1fr] gap-4">
                          <span className="text-xs font-medium tabular-nums text-sienna pt-1">
                            {line.time}
                          </span>
                          <div>
                            {line.speaker && (
                              <p className="text-xs font-medium text-umber mb-1">{line.speaker}</p>
                            )}
                            <p className="text-sm sm:text-base text-espresso leading-relaxed">
                              {line.text}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: STORY CHAPTERS */}
              {tab === 'chapters' && (
                <div className="space-y-4">
                  {chapters.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-sand-strong bg-parchment/50 p-8 text-center">
                      <Layers className="w-6 h-6 text-sienna mx-auto mb-2" />
                      <p className="text-sm text-espresso font-medium">No story chapters yet</p>
                      <p className="text-xs text-umber mt-1">
                        Click &ldquo;Chapters&rdquo; above to organize this recording into meaningful parts.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {chapters.map((ch, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-sand-border bg-parchment/60 p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-serif text-lg text-espresso font-medium">
                              {idx + 1}. {ch.title}
                            </h3>
                            <span className="text-[11px] font-medium text-sienna tabular-nums">
                              {ch.timestamp_hint}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-umber leading-relaxed">{ch.summary}</p>
                          {ch.excerpt && (
                            <p className="text-xs italic text-taupe pt-1">&ldquo;{ch.excerpt}&rdquo;</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: HIGHLIGHTS & MENTIONS */}
              {tab === 'highlights' && (
                <div className="space-y-4">
                  {!highlights ? (
                    <div className="rounded-2xl border border-dashed border-sand-strong bg-parchment/50 p-8 text-center">
                      <Quote className="w-6 h-6 text-sienna mx-auto mb-2" />
                      <p className="text-sm text-espresso font-medium">No highlights extracted yet</p>
                      <p className="text-xs text-umber mt-1">
                        Click &ldquo;Highlights&rdquo; above to pull key moments, direct quotes, people, dates, and places mentioned in this story.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {highlights.highlights?.length > 0 && (
                        <div className="rounded-2xl border border-sand-border bg-parchment/60 p-4 space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-sienna">
                            Key Moments
                          </p>
                          <ul className="space-y-1.5 text-sm text-espresso">
                            {highlights.highlights.map((h, i) => (
                              <li key={i}>• {h}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {highlights.quotes?.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-chestnut">
                            Notable Quotations
                          </p>
                          {highlights.quotes.map((q, i) => (
                            <blockquote
                              key={i}
                              className="border-l-2 border-sienna pl-4 font-serif italic text-base text-espresso/90"
                            >
                              &ldquo;{q}&rdquo;
                            </blockquote>
                          ))}
                        </div>
                      )}
                      <div className="grid sm:grid-cols-3 gap-3">
                        {[
                          { label: 'People Mentioned', items: highlights.people || [] },
                          { label: 'Dates & Eras', items: highlights.dates || [] },
                          { label: 'Places Mentioned', items: highlights.places || [] },
                        ].map((group) => (
                          <div
                            key={group.label}
                            className="rounded-xl border border-sand-border bg-warm-white p-3.5"
                          >
                            <p className="text-[11px] font-medium text-taupe mb-2">{group.label}</p>
                            {group.items.length === 0 ? (
                              <p className="text-xs text-taupe/70">None mentioned</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {group.items.map((x) => (
                                  <span
                                    key={x}
                                    className="px-2 py-0.5 rounded-full bg-parchment text-xs text-espresso"
                                  >
                                    {x}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: TRANSLATE */}
              {tab === 'translate' && (
                <div className="rounded-2xl bg-parchment/75 border border-sand-border p-5 space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-espresso">
                      <Languages className="w-4 h-4 text-sienna" />
                      Translation
                    </div>
                    <select
                      value={translateTarget}
                      onChange={(e) => {
                        setTranslateTarget(e.target.value);
                        setTranslatedText(savedTranslations[e.target.value]?.text || '');
                      }}
                      className="text-xs px-3 py-1.5 rounded-lg bg-warm-white border border-sand-strong text-espresso outline-none"
                    >
                      {SARVAM_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label} ({l.code})
                        </option>
                      ))}
                    </select>
                    <select
                      value={translateModel}
                      onChange={(e) => setTranslateModel(e.target.value)}
                      className="text-xs px-3 py-1.5 rounded-lg bg-warm-white border border-sand-strong text-espresso outline-none"
                    >
                      <option value="mayura:v1">Everyday tone</option>
                      <option value="sarvam-translate:v1">Formal tone</option>
                    </select>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleTranslate}
                      disabled={translateLoading}
                    >
                      {translateLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {translateLoading ? 'Translating…' : 'Translate Story'}
                    </Button>
                  </div>

                  <p className="text-[11px] text-taupe">
                    Translated versions are saved separately so the original story and transcript remain intact.
                  </p>

                  {translateError && (
                    <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
                      {translateError}
                    </p>
                  )}

                  {(translatedText || activeSavedTranslation?.text) && (
                    <div className="p-4 rounded-xl bg-warm-white border border-sand-border space-y-2">
                      <p className="text-[11px] text-taupe">
                        Saved translation · {activeSavedTranslation?.model || translateModel} · Target: {translateTarget}
                      </p>
                      <p className="text-sm sm:text-base text-espresso leading-relaxed whitespace-pre-wrap">
                        {translatedText || activeSavedTranslation?.text}
                      </p>
                    </div>
                  )}

                  {Object.keys(savedTranslations).length > 0 && (
                    <p className="text-[11px] text-taupe">
                      Saved languages: {Object.keys(savedTranslations).join(', ')}
                    </p>
                  )}
                </div>
              )}

              {/* TAB: ASK THIS STORY & STORY GAPS */}
              {tab === 'qa' && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-sand-border bg-parchment/60 p-5 space-y-3">
                    <p className="text-sm font-medium text-espresso flex items-center gap-1.5">
                      <MessageSquareQuote className="w-4 h-4 text-sienna" />
                      Ask Questions About This Story
                    </p>
                    <p className="text-xs text-umber">
                      Answers are grounded strictly in this memory — missing details are clearly reported.
                    </p>
                    <form onSubmit={handleAskMemory} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={qaQuestion}
                        onChange={(e) => setQaQuestion(e.target.value)}
                        placeholder="e.g., Which place is mentioned in this memory?"
                        className="flex-1 px-3.5 py-2 rounded-xl bg-warm-white border border-sand-strong text-sm text-espresso outline-none focus:border-sienna"
                      />
                      <Button type="submit" variant="primary" size="sm" disabled={qaLoading || !qaQuestion.trim()}>
                        {qaLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        Ask
                      </Button>
                    </form>
                    {qaError && <p className="text-xs text-[#9E3524]">{qaError}</p>}
                    {qaAnswer && (
                      <div className="rounded-xl bg-warm-white border border-sand-border p-4 text-sm text-espresso leading-relaxed whitespace-pre-wrap">
                        {qaAnswer}
                      </div>
                    )}
                  </div>

                  {storyGaps && (
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="rounded-2xl border border-sand-border bg-warm-white p-4 space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-sienna">
                          Missing Details
                        </p>
                        <ul className="space-y-1.5 text-xs text-espresso leading-relaxed">
                          {(storyGaps.missing_details || []).map((item, i) => (
                            <li key={i}>• {item}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-2xl border border-sand-border bg-parchment/70 p-4 space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-chestnut">
                          Questions to Ask Elders
                        </p>
                        <ul className="space-y-1.5 text-xs text-espresso leading-relaxed">
                          {(storyGaps.follow_up_questions || []).map((item, i) => (
                            <li key={i}>• {item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Separate Generated Narration Player (Bulbul TTS) + Content Studio */}
              <div className="rounded-2xl bg-parchment/70 border border-sand-border p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-espresso flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-sienna" />
                      Voice Narration
                    </p>
                    <p className="text-xs text-taupe mt-0.5">
                      Synthesized separately so the original family recording stays untouched.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Narration language"
                      value={narrationLang}
                      onChange={(e) => setNarrationLang(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-warm-white border border-sand-strong text-espresso outline-none"
                    >
                      {SARVAM_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>{l.label}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Narration speaker"
                      value={narrationSpeaker}
                      onChange={(e) => setNarrationSpeaker(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-warm-white border border-sand-strong text-espresso outline-none"
                    >
                      {BULBUL_SPEAKERS.map((s) => (
                        <option key={s.id || 'default'} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleBulbulNarrate}
                      disabled={narrationLoading}
                    >
                      {narrationLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {narrationLoading ? 'Generating…' : 'Narrate Story'}
                    </Button>
                  </div>
                </div>

                {narrationError && (
                  <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2">
                    {narrationError}
                  </p>
                )}

                {narrationUrl && <audio src={narrationUrl} controls className="w-full h-10" />}

                {/* Collapsible Content Studio (consent-gated voice cloning & dubbing) */}
                <div className="pt-3 border-t border-sand-border/80">
                  <button
                    type="button"
                    onClick={() => setShowStudio((v) => !v)}
                    className="w-full flex items-center justify-between text-xs font-medium text-chestnut hover:text-sienna cursor-pointer"
                  >
                    <span>Content Studio: Voice Cloning &amp; Multilingual Dubbing (consent required)</span>
                    {showStudio ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {showStudio && (
                    <div className="mt-3 space-y-3 text-xs text-umber">
                      <label className="flex items-start gap-2.5 rounded-xl bg-warm-white border border-sand-border p-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={studioConsent}
                          onChange={(e) => setStudioConsent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-sienna"
                        />
                        <span>
                          I confirm explicit consent from{' '}
                          <strong className="text-espresso">{studioSubject || memory.memberName}</strong>{' '}
                          before synthesizing their voice or dubbing this story.
                        </span>
                      </label>

                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={studioSubject}
                          onChange={(e) => setStudioSubject(e.target.value)}
                          placeholder="Speaker name for consent log"
                          className="px-3 py-2 rounded-lg bg-warm-white border border-sand-strong text-xs text-espresso outline-none"
                        />
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={handleLoadVoices} disabled={studioBusy}>
                            Load Saved Voices
                          </Button>
                          {studioVoices?.length > 0 && (
                            <select
                              value={studioVoiceId}
                              onChange={(e) => setStudioVoiceId(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-warm-white border border-sand-strong text-xs text-espresso outline-none"
                            >
                              {studioVoices.map((v) => {
                                const vid = v.voice_id || v.id;
                                return (
                                  <option key={vid} value={vid}>{v.name || vid}</option>
                                );
                              })}
                            </select>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" onClick={handleCloneSpeak} disabled={studioBusy}>
                          {studioBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Narrate with Cloned Voice
                        </Button>
                        <select
                          value={dubTarget}
                          onChange={(e) => setDubTarget(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg bg-warm-white border border-sand-strong text-xs text-espresso outline-none"
                        >
                          {SARVAM_LANGUAGES.map((l) => (
                            <option key={l.code} value={l.code}>Dub to {l.label}</option>
                          ))}
                        </select>
                        <Button variant="outline" size="sm" onClick={handleCreateDubJob} disabled={studioBusy}>
                          Start Dubbing Job
                        </Button>
                      </div>

                      {studioError && <p className="text-[#9E3524]">{studioError}</p>}
                      {studioAudioUrl && <audio src={studioAudioUrl} controls className="w-full h-9" />}
                      {dubJob && (
                        <p className="text-[#3F5C38]">
                          Dubbing job created: {dubJob.job_id || dubJob.id || 'Submitted'}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Metadata & Linked Media Sidebar */}
            <aside className="lg:col-span-4 lg:pl-6 lg:border-l border-sand-border">
              <dl className="divide-y divide-sand-border/80 text-sm">
                <div className="pb-3">
                  <dt className="text-xs text-taupe">Storyteller</dt>
                  <dd className="font-medium text-espresso mt-0.5">{memory.memberName}</dd>
                  <dd className="text-xs text-umber">{memory.relation}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-taupe">Recorded By</dt>
                  <dd className="font-medium text-espresso mt-0.5">{memory.recordedBy || 'Family member'}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-taupe">Language &amp; Place</dt>
                  <dd className="font-medium text-espresso mt-0.5">
                    {memory.language} · {memory.location}
                  </dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-taupe mb-1">Tags</dt>
                  <dd className="text-xs text-umber">{(memory.tags || []).join(' · ') || 'None yet'}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-taupe mb-1">Recording Consent</dt>
                  <dd className="text-xs text-espresso">
                    {memory.hasRecordingConsent ? 'Confirmed by uploader' : 'Not recorded'}
                  </dd>
                </div>
                {linkedPhotos.length > 0 && (
                  <div className="py-3 space-y-2">
                    <dt className="text-xs text-taupe">Linked Photos &amp; Documents</dt>
                    <dd className="grid grid-cols-2 gap-2">
                      {linkedPhotos.map((ph) => (
                        <Link
                          key={ph.id}
                          to="/gallery"
                          className="rounded-lg overflow-hidden border border-sand-border hover:border-sienna transition-colors bg-parchment"
                        >
                          {isPdfFile(ph) ? (
                            <div className="aspect-square flex flex-col items-center justify-center p-2 text-center">
                              <FileText className="w-6 h-6 text-sienna mb-1" />
                              <span className="text-[10px] text-espresso line-clamp-2">{ph.title}</span>
                            </div>
                          ) : (
                            <img
                              src={ph.restoredImageUrl || ph.imageUrl}
                              alt={ph.title}
                              referrerPolicy="no-referrer"
                              className="aspect-square w-full object-cover"
                            />
                          )}
                        </Link>
                      ))}
                    </dd>
                  </div>
                )}
                <div className="pt-4 space-y-2.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handlePrismCheck}
                    disabled={prismLoading}
                  >
                    {prismLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-sienna" />
                    )}
                    {prismLoading ? 'Analyzing…' : 'Categorize & Review'}
                  </Button>
                  {prismError && <p className="text-xs text-[#9E3524]">{prismError}</p>}
                  {prismSummary && (
                    <div className="rounded-xl bg-parchment border border-sand-border p-3.5 space-y-2 text-xs">
                      <div>
                        <span className="text-taupe">Category: </span>
                        <span className="font-medium text-espresso capitalize">
                          {prismSummary.category || 'Unclassified'}
                          {prismSummary.categoryConfidence != null ? ` (${prismSummary.categoryConfidence}%)` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-taupe">Sensitivity: </span>
                        <span className="font-medium text-espresso capitalize">
                          {prismSummary.sensitivity || 'Normal'}
                          {prismSummary.sensitivityConfidence != null ? ` (${prismSummary.sensitivityConfidence}%)` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-taupe">Archival Notes: </span>
                        <span className="text-espresso">
                          {[
                            prismSummary.audioWorthy ? 'Good for narration' : null,
                            prismSummary.historicalDetail ? 'Historical details noted' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Standard family entry'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </dl>
            </aside>
          </div>
        </div>
      </article>

      {/* Related Memories */}
      {related.length > 0 && (
        <section className="space-y-5">
          <h2 className="font-serif text-2xl text-espresso font-medium">Related Family Stories</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {related.map((item) => (
              <MemoryCard
                key={item.id}
                memory={item}
                onToggleFavorite={handleToggleFavorite}
                onToggleBookmark={onToggleBookmark}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default MemoryDetails;
