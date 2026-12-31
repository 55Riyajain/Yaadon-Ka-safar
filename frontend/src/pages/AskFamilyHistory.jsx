import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Headphones,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { Button } from '../components/Button';
import { SaveDeleteBar } from '../components/SaveDeleteBar';
import { useLanguage } from '../i18n/LanguageContext';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';

const SAVED_QA_KEY = 'yaadon_saved_qa_v1';

function loadSavedQa() {
  try {
    const raw = localStorage.getItem(SAVED_QA_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'assistant',
    text: 'Namaste. Ask anything about your saved family tree, relationships, photographs, and recorded memories—by typing or voice. Answers come strictly from your authorized family space and never invent missing facts.',
    time: 'Now',
    sources: [],
    grounded: null,
  },
];

const HERITAGE_PROMPTS = [
  'Who were my grandparents?',
  'How many siblings did my grandfather have?',
  'Who are my cousins?',
  'What is the story behind our oldest photograph?',
  'Which family events happened in 1995?',
];

export function AskFamilyHistory({ memories = [], members = [], onShowToast }) {
  const { t } = useLanguage();
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [thinking, setThinking] = useState(false);
  const [apiError, setApiError] = useState('');
  const [savedQa, setSavedQa] = useState(loadSavedQa);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const bottomRef = useRef(null);

  const persistSavedQa = (next) => {
    setSavedQa(next);
    try {
      localStorage.setItem(SAVED_QA_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleToggleSaveMessage = (msg) => {
    const exists = savedQa.some((item) => item.id === msg.id);
    if (exists) {
      persistSavedQa(savedQa.filter((item) => item.id !== msg.id));
      onShowToast?.(t('common.unsavedNotice'));
      return;
    }
    const idx = messages.findIndex((m) => m.id === msg.id);
    const prevUser = idx > 0 ? [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user') : null;
    persistSavedQa([
      {
        id: msg.id,
        question: prevUser?.text || '',
        answer: msg.text,
        time: msg.time || '',
      },
      ...savedQa,
    ]);
    onShowToast?.(t('common.savedNotice'));
  };

  const handleDeleteMessage = (msgId) => {
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
    if (savedQa.some((item) => item.id === msgId)) {
      persistSavedQa(savedQa.filter((item) => item.id !== msgId));
    }
  };

  const handleDeleteSavedQa = (qaId) => {
    persistSavedQa(savedQa.filter((item) => item.id !== qaId));
  };

  // Voice question input (Dictate / Saaras)
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  // Bulbul read-aloud state
  const [speakingId, setSpeakingId] = useState('');
  const [replyAudioUrl, setReplyAudioUrl] = useState('');

  // Voice Agents (Samvaad) expandable companion check
  const [showVoiceAgents, setShowVoiceAgents] = useState(false);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [agentsError, setAgentsError] = useState('');
  const [deployments, setDeployments] = useState(null);

  const backendSignedIn = hasAccessToken();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, thinking]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (replyAudioUrl) URL.revokeObjectURL(replyAudioUrl);
    };
  }, [replyAudioUrl]);

  const askQuestion = async (rawText) => {
    const text = rawText.trim();
    if (!text || thinking) return;
    if (!backendSignedIn) {
      setApiError('This browser-only demo is not connected to a backend account. Sign in or create an account to use family-history chat.');
      return;
    }

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    setApiError('');
    setInput('');
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text, time: nowTime },
    ]);
    setThinking(true);

    const res = await sarvamApi.askHistory(text, selectedMemberId || null, 5);
    setThinking(false);

    if (!res.ok || !res.data) {
      setApiError(res.error || 'Answers are unavailable right now. Please try again shortly.');
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text:
            res.error ||
            'Answers are unavailable right now. Please try again shortly.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          sources: [],
          isError: true,
        },
      ]);
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.data.answer || 'No answer was returned by the model.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sources: Array.isArray(res.data.sources) ? res.data.sources : [],
        grounded: res.data.grounded,
        model: res.data.model,
      },
    ]);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    askQuestion(input);
  };

  const toggleVoiceInput = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!backendSignedIn) {
      setApiError('Voice questions require a signed-in backend account.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setApiError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      setApiError('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (!blob.size) return;
        setTranscribing(true);
        const file = new File([blob], 'question.webm', { type: blob.type || 'audio/webm' });
        // Prefer Dictate for clean short questions; fall back cleanly to error if backend offline
        const res = await sarvamApi.dictateClip(file, 'auto', 'clean');
        setTranscribing(false);
        if (!res.ok || !res.data) {
          setApiError(res.error || 'Could not transcribe voice question.');
          return;
        }
        const spoken = (res.data.text || res.data.transcript || res.data.output || '').trim();
        if (spoken) {
          setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
          onShowToast?.('Question transcribed');
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setApiError('Microphone access was denied.');
    }
  };

  const handleReadAloud = async (msg) => {
    if (!backendSignedIn) {
      setApiError('Voice playback requires a signed-in backend account.');
      return;
    }
    setApiError('');
    setSpeakingId(msg.id);
    const hasDevanagari = /[\u0900-\u097F]/.test(msg.text || '');
    const res = await sarvamApi.speakText(
      (msg.text || '').slice(0, 2000),
      hasDevanagari ? 'hi-IN' : 'en-IN'
    );
    setSpeakingId('');
    if (!res.ok || !res.data) {
      setApiError(res.error || 'Could not generate voice playback.');
      return;
    }
    if (replyAudioUrl) URL.revokeObjectURL(replyAudioUrl);
    setReplyAudioUrl(URL.createObjectURL(res.data));
  };

  const handleCheckVoiceAgents = async () => {
    if (!backendSignedIn) {
      setAgentsError('Voice companions require a signed-in backend account.');
      return;
    }
    setAgentsError('');
    setAgentsLoading(true);
    const res = await sarvamApi.listDeployments();
    setAgentsLoading(false);
    if (!res.ok) {
      setAgentsError(res.error || 'Voice companion is not available right now.');
      setDeployments(null);
      return;
    }
    const items = Array.isArray(res.data?.deployments)
      ? res.data.deployments
      : Array.isArray(res.data)
        ? res.data
        : [];
    setDeployments(items);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Ask Your Family History
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5 max-w-2xl">
            Ask questions about childhood stories, places, recipes, and voices—answered strictly from your authorized family archive.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {confirmClearChat ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMessages(INITIAL_MESSAGES);
                  setApiError('');
                  setConfirmClearChat(false);
                }}
                className="rounded-lg bg-[#9E3524] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#822B1D] transition-colors cursor-pointer"
              >
                {t('common.confirm')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearChat(false)}
                className="rounded-lg border border-sand-border bg-warm-white px-3 py-1.5 text-xs font-medium text-umber hover:text-espresso transition-colors cursor-pointer"
              >
                {t('common.cancel')}
              </button>
            </>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmClearChat(true)}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('common.delete')}
            </Button>
          )}
        </div>
      </div>

      {!backendSignedIn && (
        <div
          role="status"
          className="rounded-xl border border-sand-border bg-parchment px-4 py-3 text-sm text-umber"
        >
          This demo account keeps data in this browser and is not connected to the backend.{' '}
          <Link to="/login" className="font-medium text-chestnut underline underline-offset-2">
            Sign in
          </Link>{' '}
          or{' '}
          <Link to="/signup" className="font-medium text-chestnut underline underline-offset-2">
            create a cloud account
          </Link>{' '}
          to use server-backed chat and voice features.
        </div>
      )}


      {replyAudioUrl && (
        <div className="card-heirloom rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-espresso flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-sienna" />
            Voice Reply
          </span>
          <audio src={replyAudioUrl} controls autoPlay className="flex-1 min-w-[220px] h-9" />
          <button
            type="button"
            onClick={() => {
              URL.revokeObjectURL(replyAudioUrl);
              setReplyAudioUrl('');
            }}
            className="text-xs text-taupe hover:text-espresso cursor-pointer"
          >
            Close
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 card-heirloom rounded-3xl flex flex-col min-h-[540px] max-h-[70vh] overflow-hidden">
          <div className="px-6 py-4 border-b border-sand-border bg-parchment/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sienna" />
              <p className="text-sm font-medium text-espresso">Family Memory Companion</p>
            </div>
            <div className="flex items-center gap-3">
              {members.length > 0 && (
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  aria-label="Filter by family member"
                  className="text-xs bg-warm-white border border-sand-border rounded-lg px-2.5 py-1.5 text-espresso outline-none focus:border-sienna"
                >
                  <option value="">All family members</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}
              <span className="text-xs text-taupe tabular-nums whitespace-nowrap">
                {memories.length === 0
                  ? 'No local memories'
                  : `${memories.length} local ${memories.length === 1 ? 'memory' : 'memories'}`}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const sources = msg.sources || [];

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-chestnut text-warm-white rounded-br-sm'
                        : msg.isError
                          ? 'bg-[#FBECE9] text-[#8F2F20] border border-[#EBC6BF] rounded-bl-sm'
                          : 'bg-parchment text-espresso border border-sand-border rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {sources.length > 0 && (
                    <div className="mt-3 w-full max-w-[88%] grid sm:grid-cols-2 gap-2.5">
                      {sources.map((src) => (
                        <Link
                          key={src.memory_id}
                          to={`/memories/${src.memory_id}`}
                          className="p-2.5 rounded-xl bg-cream border border-sand-border hover:border-sienna/60 transition-colors flex items-center gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-espresso truncate">{src.title}</p>
                            <p className="text-[11px] text-taupe tabular-nums truncate">
                              {src.memory_date || ''}
                              {src.member_name ? ` · ${src.member_name}` : ''}
                            </p>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-taupe shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 text-[11px] text-taupe mt-1.5 px-1 tabular-nums">
                    <span>
                      {isUser ? 'You' : 'Archive Companion'}
                      {msg.grounded === false ? ' · No matching memory found' : ''}
                      {' · '}
                      {msg.time}
                    </span>
                    {!isUser && !msg.isError && msg.id !== 'welcome' && (
                      <button
                        type="button"
                        onClick={() => handleReadAloud(msg)}
                        disabled={speakingId === msg.id}
                        className="inline-flex items-center gap-1 text-chestnut hover:text-sienna cursor-pointer"
                      >
                        {speakingId === msg.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                        Listen
                      </button>
                    )}
                  </div>
                  {msg.id !== 'welcome' && (
                    <SaveDeleteBar
                      compact
                      saved={savedQa.some((item) => item.id === msg.id)}
                      onSave={!isUser && !msg.isError ? () => handleToggleSaveMessage(msg) : undefined}
                      onDelete={() => handleDeleteMessage(msg.id)}
                      className="mt-1.5"
                    />
                  )}
                </div>
              );
            })}

            {thinking && (
              <div className="rounded-2xl rounded-bl-sm bg-parchment border border-sand-border px-4 py-3 text-sm text-taupe w-fit">
                Searching your family memories…
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {messages.length <= 1 && (
            <div className="px-5 py-3 border-t border-sand-border/70 bg-parchment/40 flex flex-wrap gap-2">
              {HERITAGE_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askQuestion(q)}
                  disabled={!backendSignedIn}
                  className="text-xs px-3 py-1.5 rounded-lg bg-warm-white border border-sand-border text-umber hover:border-sienna hover:text-espresso transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {apiError && (
            <div className="mx-4 mb-2 px-3.5 py-2 rounded-xl bg-[#FBECE9] border border-[#EBC6BF] text-xs text-[#9E3524] flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{apiError}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-sand-border bg-warm-white flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={!backendSignedIn || transcribing}
              aria-label={recording ? 'Stop voice question' : 'Ask by voice'}
              title={recording ? 'Stop recording' : 'Record voice question'}
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                recording
                  ? 'bg-sienna text-warm-white'
                  : 'bg-parchment border border-sand-strong text-chestnut hover:text-sienna'
              }`}
            >
              {transcribing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : recording ? (
                <Square className="w-4 h-4 fill-current" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!backendSignedIn}
              placeholder={recording ? 'Listening… tap stop when finished' : 'Ask about a family story, recipe, festival, or letter…'}
              className="flex-1 px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
            />
            <Button type="submit" variant="primary" size="md" disabled={!backendSignedIn || !input.trim() || thinking}>
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{thinking ? 'Asking…' : 'Send'}</span>
            </Button>
          </form>
        </div>

        <aside className="lg:col-span-4 space-y-5">
          <div className="card-heirloom rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2 text-sienna">
              <ShieldCheck className="w-4 h-4" />
              <h2 className="font-serif text-xl text-espresso font-medium">
                Grounded Answers Only
              </h2>
            </div>
            <p className="text-xs text-umber leading-relaxed">
              Every reply draws strictly from your saved titles, transcripts, stories, and tags. Missing facts are noted honestly instead of guessed.
            </p>
            {memories.length === 0 && (
              <div className="pt-2">
                <Button to="/record" variant="subtle" size="sm" className="w-full">
                  Record First Memory
                </Button>
              </div>
            )}
          </div>

          {savedQa.length > 0 && (
            <div className="card-heirloom rounded-2xl p-5 space-y-3">
              <h2 className="font-serif text-lg text-espresso font-medium">
                {t('common.saved')} ({savedQa.length})
              </h2>
              <ul className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {savedQa.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl bg-cream border border-sand-border p-3 space-y-2"
                  >
                    {item.question && (
                      <p className="text-xs font-medium text-espresso line-clamp-2">
                        {item.question}
                      </p>
                    )}
                    <p className="text-xs text-umber leading-relaxed line-clamp-3">
                      {item.answer}
                    </p>
                    <SaveDeleteBar
                      compact
                      saved
                      onSave={() => {
                        persistSavedQa(savedQa.filter((q) => q.id !== item.id));
                        onShowToast?.(t('common.unsavedNotice'));
                      }}
                      onDelete={() => handleDeleteSavedQa(item.id)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Expandable Voice Agents (Samvaad) companion check */}
          <div className="card-heirloom rounded-2xl p-5 space-y-3">
            <button
              type="button"
              onClick={() => setShowVoiceAgents((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2 font-serif text-lg text-espresso font-medium">
                <Headphones className="w-4 h-4 text-sienna" />
                Voice Companion
              </span>
              {showVoiceAgents ? (
                <ChevronUp className="w-4 h-4 text-taupe" />
              ) : (
                <ChevronDown className="w-4 h-4 text-taupe" />
              )}
            </button>

            {showVoiceAgents && (
              <div className="space-y-3 pt-2 border-t border-sand-border text-xs text-umber">
                <p className="leading-relaxed">
                  Interactive voice conversations are currently unavailable.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={handleCheckVoiceAgents}
                  disabled={!backendSignedIn || agentsLoading}
                >
                  {agentsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Check Connected Voice Agents
                </Button>
                {agentsError && (
                  <p className="text-[#9E3524] leading-relaxed">{agentsError}</p>
                )}
                {Array.isArray(deployments) && (
                  deployments.length === 0 ? (
                    <p className="text-taupe">No voice agent deployments found in this workspace yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {deployments.map((d, idx) => (
                        <li key={d.id || idx} className="rounded-lg bg-parchment border border-sand-border px-3 py-2 text-espresso">
                          {d.name || d.id || `Deployment ${idx + 1}`}
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default AskFamilyHistory;
