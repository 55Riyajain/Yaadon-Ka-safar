import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Mic, Pause, Play, RefreshCw, Square } from 'lucide-react';
import { Button } from '../components/Button';
import { FAMILY_IMAGES } from '../data/familyMembers';
import { formatDuration, MEMORY_CATEGORIES, RECORDING_PROMPTS } from '../data/memories';

const PHOTO_CHOICES = [
  { label: 'Family Veranda', url: FAMILY_IMAGES.heroVeranda },
  { label: 'Morning Kitchen', url: FAMILY_IMAGES.grandmotherKitchen },
  { label: 'Courtyard Swing', url: FAMILY_IMAGES.vintageCourtyard },
  { label: 'Heirloom Album', url: FAMILY_IMAGES.weddingAlbum },
  { label: 'Monsoon Chai', url: FAMILY_IMAGES.monsoonChai },
];

export function RecordMemory({ members, user, onSaveMemory }) {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [memberId, setMemberId] = useState(members[0]?.id || '');
  const [customMemberName, setCustomMemberName] = useState('');
  const [language, setLanguage] = useState('Hindi');
  const [category, setCategory] = useState('Childhood');
  const [year, setYear] = useState('2024');
  const [location, setLocation] = useState('Jaipur, Rajasthan');
  const [notes, setNotes] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState(FAMILY_IMAGES.monsoonChai);
  const [promptIndex, setPromptIndex] = useState(0);
  const [error, setError] = useState('');

  // Recording states
  const [status, setStatus] = useState('idle'); // idle | recording | paused | ready
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);

  const timerRef = useRef(null);
  const previewTimerRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const audioElRef = useRef(null);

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
      if (previewTimerRef.current) window.clearInterval(previewTimerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const startRecording = async () => {
    setError('');
    setIsPlayingPreview(false);
    setPreviewProgress(0);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl('');
    }
    setElapsedSec(0);
    setStatus('recording');

    // Use real browser microphone if permitted; gracefully simulate otherwise
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        chunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          if (blob.size > 0) {
            setAudioUrl(URL.createObjectURL(blob));
          }
          stream.getTracks().forEach((t) => t.stop());
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
      } catch {
        // Fallback smoothly to visual preview mode
      }
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
    setStatus('paused');
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current?.state === 'paused') {
      mediaRecorderRef.current.resume();
    }
    setStatus('recording');
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    }
    setStatus('ready');
    if (!notes.trim()) {
      setNotes(
        language === 'Hindi'
          ? 'Dadi ki pyaari kahani: “Shaam ki chai ke waqt jab poora parivaar aangan mein baithta tha, har kisi ke paas sunane ko ek yaad hoti thi.”'
          : '“I still remember the warm afternoon sunlight across the courtyard while we gathered around brass teacups sharing stories.”'
      );
    }
  };

  const resetRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl('');
    setElapsedSec(0);
    setPreviewProgress(0);
    setIsPlayingPreview(false);
    setStatus('idle');
  };

  const toggleSimulatedPreview = () => {
    if (isPlayingPreview) {
      setIsPlayingPreview(false);
      if (previewTimerRef.current) window.clearInterval(previewTimerRef.current);
      return;
    }
    setIsPlayingPreview(true);
    previewTimerRef.current = window.setInterval(() => {
      setPreviewProgress((prev) => {
        if (prev >= 100) {
          setIsPlayingPreview(false);
          window.clearInterval(previewTimerRef.current);
          return 0;
        }
        return prev + 4;
      });
    }, 180);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setError('Please enter a title for this memory.');
      return;
    }
    const chosenMember = members.find((m) => m.id === memberId);
    const finalMemberName = customMemberName.trim() || chosenMember?.name || 'Family Member';
    const parsedYear = parseInt(year, 10) || 2024;
    const text =
      notes.trim() ||
      'A cherished voice memory preserved inside Yaadon Ka Safar.';

    const created = onSaveMemory({
      title: title.trim(),
      memberId: chosenMember?.id || 'custom',
      memberName: finalMemberName,
      relation: chosenMember?.relation || 'Family Relative',
      recordedBy: user.name,
      language,
      year: parsedYear,
      date: new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      location: location.trim() || 'Family Home',
      category,
      durationSec: Math.max(elapsedSec, 42),
      hasAudio: true,
      isFavorite: true,
      imageUrl: selectedPhoto,
      imageCaption: `${title.trim()} — saved from ${location.trim() || 'family archive'}.`,
      description: text.slice(0, 170),
      story: text.split(/\n+/).filter(Boolean),
      transcript: [
        {
          time: '00:08',
          speaker: finalMemberName.split(' ')[0],
          text,
        },
      ],
      tags: [category.toLowerCase(), language.toLowerCase(), 'family'],
    });

    navigate(`/memories/${created.id}`);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
          Record a Memory
        </h1>
        <p className="text-sm sm:text-base text-umber mt-2 max-w-2xl">
          Record a voice story in Hindi or English, preview your audio, add a family photograph, and save it straight to the library.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Recorder Studio */}
        <div className="lg:col-span-5 card-heirloom rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center">
          <div className="w-full pb-5 mb-6 border-b border-sand-border/80">
            <div className="flex items-center justify-between text-xs text-taupe mb-2">
              <span>Conversation prompt</span>
              <button
                type="button"
                onClick={() => setPromptIndex((p) => (p + 1) % RECORDING_PROMPTS.length)}
                className="inline-flex items-center gap-1 text-sienna hover:text-sienna-hover cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Next prompt
              </button>
            </div>
            <p className="font-serif text-lg text-espresso leading-snug">
              “{RECORDING_PROMPTS[promptIndex]}”
            </p>
          </div>

          {/* Visual Microphone Button */}
          <div className="relative my-3 flex items-center justify-center">
            {status === 'recording' && (
              <span className="absolute h-36 w-36 rounded-full bg-apricot animate-ping [animation-duration:2s]" />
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
              aria-label={status === 'recording' ? 'Pause recording' : 'Start recording'}
              className={`relative z-10 h-28 w-28 rounded-full flex flex-col items-center justify-center gap-1 shadow-md transition-transform active:scale-95 cursor-pointer ${
                status === 'recording'
                  ? 'bg-sienna text-warm-white'
                  : 'bg-chestnut text-warm-white hover:bg-chestnut-hover'
              }`}
            >
              {status === 'recording' ? (
                <Pause className="w-8 h-8" />
              ) : status === 'paused' ? (
                <Play className="w-8 h-8 ml-1" />
              ) : (
                <Mic className="w-8 h-8" />
              )}
              <span className="text-[11px] font-medium">
                {status === 'recording'
                  ? 'Pause'
                  : status === 'paused'
                    ? 'Resume'
                    : 'Record'}
              </span>
            </button>
          </div>

          <p className="font-serif text-3xl text-espresso tabular-nums font-medium mt-4">
            {formatDuration(elapsedSec)}
          </p>
          <p className="text-xs text-taupe mt-1">
            {status === 'idle' && `Ready to record in ${language}`}
            {status === 'recording' && 'Recording in progress…'}
            {status === 'paused' && 'Paused — tap Resume anytime'}
            {status === 'ready' && 'Recording captured — preview below'}
          </p>

          {/* Waveform Bars */}
          <div className="w-full h-11 mt-5 flex items-center justify-center gap-1" aria-hidden="true">
            {[0.4, 0.72, 0.5, 0.9, 0.65, 0.95, 0.55, 0.85, 0.6, 0.75, 0.45, 0.82, 0.65, 0.5, 0.9, 0.62].map(
              (h, idx) => (
                <div
                  key={idx}
                  className={`w-1.5 rounded-full transition-colors ${
                    status === 'recording'
                      ? 'bg-sienna wave-bar-active'
                      : status === 'ready'
                        ? 'bg-chestnut/60'
                        : 'bg-sand-strong/70'
                  }`}
                  style={{ height: `${Math.round(h * 100)}%`, animationDelay: `${(idx % 5) * 0.14}s` }}
                />
              )
            )}
          </div>

          {/* Controls */}
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {(status === 'recording' || status === 'paused') && (
              <Button variant="secondary" size="sm" onClick={stopRecording}>
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Recording
              </Button>
            )}
            {status !== 'idle' && (
              <Button variant="subtle" size="sm" onClick={resetRecording}>
                Record Again
              </Button>
            )}
          </div>

          {/* Audio Preview */}
          {status === 'ready' && (
            <div className="w-full mt-6 pt-5 border-t border-sand-border text-left">
              <p className="text-xs font-medium text-umber mb-2.5">Audio Preview</p>
              {audioUrl ? (
                <audio ref={audioElRef} src={audioUrl} controls className="w-full h-10" />
              ) : (
                <div className="flex items-center gap-3 rounded-xl bg-parchment border border-sand-border px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={toggleSimulatedPreview}
                    aria-label={isPlayingPreview ? 'Pause preview' : 'Play preview'}
                    className="h-9 w-9 rounded-full bg-chestnut text-warm-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {isPlayingPreview ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="h-2 rounded-full bg-sand-strong/60 overflow-hidden">
                      <div
                        className="h-full bg-sienna transition-all duration-150"
                        style={{ width: `${previewProgress}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-taupe mt-1 tabular-nums">
                      Preview · {formatDuration(Math.max(elapsedSec, 42))} (sample playback)
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Save Details Form */}
        <form onSubmit={handleSave} className="lg:col-span-7 card-heirloom rounded-3xl p-6 sm:p-8 space-y-5">
          <h2 className="font-serif text-2xl text-espresso font-medium">Memory Details</h2>

          <div>
            <label htmlFor="rec-title" className="block text-sm font-medium text-espresso mb-1.5">
              Memory Title
            </label>
            <input
              id="rec-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Dadi’s Summer Mango Pickle Story"
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rec-member" className="block text-sm font-medium text-espresso mb-1.5">
                Family Member Name
              </label>
              <select
                id="rec-member"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.relation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rec-custom-name" className="block text-sm font-medium text-espresso mb-1.5">
                Or Type Another Name
              </label>
              <input
                id="rec-custom-name"
                type="text"
                value={customMemberName}
                onChange={(e) => setCustomMemberName(e.target.value)}
                placeholder="Optional custom storyteller"
                className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
              />
            </div>
          </div>

          {/* Language selection (Hindi / English) */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <span className="block text-sm font-medium text-espresso mb-1.5">Language</span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-parchment border border-sand-border">
                {['Hindi', 'English'].map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      language === lang
                        ? 'bg-warm-white text-espresso shadow-xs'
                        : 'text-umber hover:text-espresso'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="rec-category" className="block text-sm font-medium text-espresso mb-1.5">
                Category
              </label>
              <select
                id="rec-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              >
                {MEMORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rec-year" className="block text-sm font-medium text-espresso mb-1.5">
                Year
              </label>
              <input
                id="rec-year"
                type="number"
                min={1900}
                max={2026}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso tabular-nums focus:border-sienna outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rec-location" className="block text-sm font-medium text-espresso mb-1.5">
              Place / City
            </label>
            <input
              id="rec-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-espresso mb-2">Select a Photograph</span>
            <div className="grid grid-cols-5 gap-2.5">
              {PHOTO_CHOICES.map((p) => {
                const selected = selectedPhoto === p.url;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setSelectedPhoto(p.url)}
                    title={p.label}
                    className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      selected ? 'border-sienna scale-[0.97]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={p.url} alt={p.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    {selected && (
                      <span className="absolute top-1 right-1 h-5 w-5 rounded-full bg-sienna text-warm-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="rec-notes" className="block text-sm font-medium text-espresso mb-1.5">
              Written Story / Transcript Notes
            </label>
            <textarea
              id="rec-notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write down the memory or transcript notes here..."
              className="w-full px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none leading-relaxed resize-y"
            />
          </div>

          {error && (
            <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-taupe">
              Saves locally in your browser. Ready for future Sarvam AI transcription.
            </span>
            <Button type="submit" variant="primary" size="md">
              Save Recording
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default RecordMemory;
