import { useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  HelpCircle,
  Loader2,
  MessageSquareQuote,
  Send,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { sarvamApi } from '../../services/sarvamApi';
import { SARVAM_LANGUAGES } from '../../utils/sarvamHelpers';
import { buildMemoryCatalogPayload, getMemoryFullText } from './libraryUtils';

const INTEL_TABS = [
  { id: 'ask', label: 'Ask History', icon: MessageSquareQuote },
  { id: 'connections', label: 'Connections', icon: GitBranch },
  { id: 'quiz', label: 'Story Quiz', icon: Trophy },
  { id: 'gaps', label: 'Story Gaps', icon: HelpCircle },
];

export function FamilyIntelligencePanel({ memories = [], members = [] }) {
  const [subTab, setSubTab] = useState('ask');

  // Ask Family History (RAG)
  const [question, setQuestion] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askResult, setAskResult] = useState(null);
  const [askError, setAskError] = useState('');

  // Family Connection Discovery
  const [connLoading, setConnLoading] = useState(false);
  const [connections, setConnections] = useState(null);
  const [connError, setConnError] = useState('');

  // Family Story Quiz
  const [quizLang, setQuizLang] = useState('en-IN');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizError, setQuizError] = useState('');

  // Story Gap Detector
  const [gapMemoryId, setGapMemoryId] = useState(memories[0]?.id || '');
  const [gapLoading, setGapLoading] = useState(false);
  const [gapResult, setGapResult] = useState(null);
  const [gapError, setGapError] = useState('');

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAskLoading(true);
    setAskError('');
    setAskResult(null);
    const res = await sarvamApi.askHistory(question.trim());
    setAskLoading(false);
    if (res.ok && res.data) {
      setAskResult(res.data);
    } else {
      setAskError(
        res.error ||
          'Questions across your saved memories are unavailable right now.'
      );
    }
  };

  const handleDiscoverConnections = async () => {
    if (memories.length === 0) {
      setConnError('Save at least one family memory before discovering connections.');
      return;
    }
    setConnLoading(true);
    setConnError('');
    const res = await sarvamApi.discoverFamilyConnections(
      buildMemoryCatalogPayload(memories, 25),
      members.map((m) => ({ name: m.name || '', relation: m.relation || '' }))
    );
    setConnLoading(false);
    if (res.ok && res.data) {
      setConnections(Array.isArray(res.data.connections) ? res.data.connections : []);
    } else {
      setConnError(
        res.error ||
          'Could not find connections right now. Please try again later.'
      );
    }
  };

  const handleGenerateQuiz = async () => {
    if (memories.length === 0) {
      setQuizError('Save at least one memory to create a Family Story Quiz.');
      return;
    }
    setQuizLoading(true);
    setQuizError('');
    setQuizAnswers({});
    const res = await sarvamApi.generateFamilyQuiz(
      buildMemoryCatalogPayload(memories, 20),
      quizLang,
      5
    );
    setQuizLoading(false);
    if (res.ok && res.data) {
      setQuizQuestions(Array.isArray(res.data.questions) ? res.data.questions : []);
    } else {
      setQuizError(
        res.error ||
          'Family quiz is unavailable right now.'
      );
    }
  };

  const handleDetectGaps = async () => {
    const selected = memories.find((m) => m.id === gapMemoryId) || memories[0];
    if (!selected) {
      setGapError('Save at least one memory to check for missing story details.');
      return;
    }
    setGapLoading(true);
    setGapError('');
    const res = await sarvamApi.detectStoryGaps({
      title: selected.title,
      text: getMemoryFullText(selected),
      metadata_note: `Storyteller: ${selected.memberName || 'Unknown'} | Year: ${selected.year || 'Unknown'} | Location: ${selected.location || 'Unknown'} | Language: ${selected.language || 'Unknown'}`,
      language_code: 'en-IN',
    });
    setGapLoading(false);
    if (res.ok && res.data) {
      setGapResult({ ...res.data, memoryTitle: selected.title });
    } else {
      setGapError(
        res.error || 'Story gap check is unavailable right now.'
      );
    }
  };

  const quizScore = quizQuestions.reduce(
    (sum, q, idx) => (quizAnswers[idx] === q.correct_index ? sum + 1 : sum),
    0
  );
  const answeredCount = Object.keys(quizAnswers).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {INTEL_TABS.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition cursor-pointer ${
                active
                  ? 'bg-[#5B3A29] text-white'
                  : 'bg-[#F3ECE1] text-[#5B3A29] hover:bg-[#E7DDD0]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Ask Family History (RAG) */}
      {subTab === 'ask' && (
        <div className="card-heirloom space-y-4 rounded-3xl p-6">
          <div>
            <h2 className="font-serif text-2xl font-medium text-[#2E1E16]">
              Ask Your Family History
            </h2>
            <p className="mt-1 text-sm text-[#7A6356]">
              Ask natural-language questions grounded strictly in your saved family memories and family tree records.
            </p>
          </div>

          <form onSubmit={handleAsk} className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., What traditions did my grandparents follow during Diwali?"
              className="flex-1 rounded-xl border border-[#DFD3C3] bg-[#FBF8F3] px-4 py-2.5 text-sm text-[#2E1E16] outline-none focus:border-[#C46838]"
            />
            <button
              type="submit"
              disabled={askLoading || !question.trim()}
              className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60"
            >
              {askLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Ask Archive
            </button>
          </form>

          {askError && (
            <p className="rounded-xl bg-[#FDF0EC] px-4 py-2.5 text-xs text-[#9C4221]">{askError}</p>
          )}

          {askResult && (
            <div className="space-y-3 rounded-2xl border border-[#EAE1D5] bg-[#FBF8F3] p-5">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#2E1E16]">
                {askResult.answer || askResult.content}
              </p>
              {Array.isArray(askResult.sources) && askResult.sources.length > 0 && (
                <div className="border-t border-[#E5DBCE] pt-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6356]">
                    Sources cited
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {askResult.sources.map((src, i) => (
                      <span
                        key={src.id || i}
                        className="rounded-full bg-white px-3 py-1 text-xs text-[#5B3A29] border border-[#E5DBCE]"
                      >
                        {src.title || src.memory_title || 'Saved memory'}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Family Connection Discovery */}
      {subTab === 'connections' && (
        <div className="card-heirloom space-y-4 rounded-3xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#2E1E16]">
                Family Connection Discovery
              </h2>
              <p className="mt-1 text-sm text-[#7A6356]">
                Identify relationships and recurring relatives explicitly mentioned across your saved stories.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDiscoverConnections}
              disabled={connLoading || memories.length === 0}
              className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60"
            >
              {connLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {connLoading ? 'Scanning stories...' : 'Discover Connections'}
            </button>
          </div>

          {connError && (
            <p className="rounded-xl bg-[#FDF0EC] px-4 py-2.5 text-xs text-[#9C4221]">{connError}</p>
          )}

          {connections !== null && connections.length === 0 && (
            <p className="rounded-2xl border border-dashed border-[#DFD3C3] bg-[#FBF8F3] px-4 py-8 text-center text-sm text-[#7A6356]">
              No explicit relationship mentions were found across your saved stories yet.
            </p>
          )}

          {connections && connections.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {connections.map((c, idx) => (
                <div
                  key={`${c.person_a}-${c.person_b}-${idx}`}
                  className="rounded-2xl border border-[#EAE1D5] bg-[#FBF8F3] p-4 space-y-1.5"
                >
                  <p className="text-sm font-semibold text-[#2E1E16]">
                    {c.person_a}{' '}
                    <span className="font-normal text-[#C46838]">— {c.relationship} —</span>{' '}
                    {c.person_b}
                  </p>
                  {c.evidence && (
                    <p className="text-xs leading-relaxed text-[#6A5346]">&ldquo;{c.evidence}&rdquo;</p>
                  )}
                  <p className="text-[11px] text-[#8C7568]">Source: {c.source_title}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Family Story Quiz */}
      {subTab === 'quiz' && (
        <div className="card-heirloom space-y-4 rounded-3xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#2E1E16]">
                Family Story Quiz
              </h2>
              <p className="mt-1 text-sm text-[#7A6356]">
                Generate interactive trivia questions grounded strictly in your saved family stories so younger generations can learn their roots.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={quizLang}
                onChange={(e) => setQuizLang(e.target.value)}
                className="rounded-xl border border-[#DFD3C3] bg-white px-3 py-2 text-xs text-[#3B261C]"
              >
                {SARVAM_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleGenerateQuiz}
                disabled={quizLoading || memories.length === 0}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs disabled:opacity-60"
              >
                {quizLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trophy className="h-3.5 w-3.5" />}
                {quizLoading ? 'Creating...' : quizQuestions.length ? 'Regenerate Quiz' : 'Start Quiz'}
              </button>
            </div>
          </div>

          {quizError && (
            <p className="rounded-xl bg-[#FDF0EC] px-4 py-2.5 text-xs text-[#9C4221]">{quizError}</p>
          )}

          {quizQuestions.length > 0 && (
            <div className="space-y-4">
              {answeredCount === quizQuestions.length && (
                <div className="rounded-2xl border border-[#C8DEC9] bg-[#F2F8F2] px-4 py-3 text-sm font-medium text-[#2C5E36]">
                  Score: {quizScore} / {quizQuestions.length} correct from your family archive.
                </div>
              )}

              {quizQuestions.map((q, qIdx) => {
                const picked = quizAnswers[qIdx];
                const revealed = picked !== undefined;
                return (
                  <div
                    key={qIdx}
                    className="rounded-2xl border border-[#EAE1D5] bg-[#FBF8F3] p-4 space-y-3"
                  >
                    <p className="font-serif text-lg text-[#2E1E16]">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked === optIdx;
                        const isCorrect = optIdx === q.correct_index;
                        let style = 'border-[#E0D5C7] bg-white text-[#3B261C] hover:border-[#C46838]';
                        if (revealed) {
                          if (isCorrect) style = 'border-[#5F9A66] bg-[#EEF7EF] text-[#22522A]';
                          else if (isPicked) style = 'border-[#C97363] bg-[#FDF0EC] text-[#9C3725]';
                          else style = 'border-[#EAE1D5] bg-white/70 text-[#8C7568]';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={revealed}
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                            }
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition cursor-pointer ${style}`}
                          >
                            <span>{opt}</span>
                            {revealed && isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                            {revealed && isPicked && !isCorrect && <XCircle className="h-4 w-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {revealed && (
                      <p className="text-xs text-[#6A5346]">
                        {q.explanation}{' '}
                        {q.source_title && (
                          <span className="text-[#8C7568]">(Source: {q.source_title})</span>
                        )}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Story Gap Detector */}
      {subTab === 'gaps' && (
        <div className="card-heirloom space-y-4 rounded-3xl p-6">
          <div>
            <h2 className="font-serif text-2xl font-medium text-[#2E1E16]">
              Story Gap Detector
            </h2>
            <p className="mt-1 text-sm text-[#7A6356]">
              Select a memory to find missing details and warm follow-up questions to ask your relatives on your next call.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <select
              value={gapMemoryId || memories[0]?.id || ''}
              onChange={(e) => setGapMemoryId(e.target.value)}
              className="flex-1 rounded-xl border border-[#DFD3C3] bg-[#FBF8F3] px-3.5 py-2.5 text-sm text-[#2E1E16]"
            >
              {memories.length === 0 ? (
                <option value="">No saved memories yet</option>
              ) : (
                memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.memberName || 'Family'})
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={handleDetectGaps}
              disabled={gapLoading || memories.length === 0}
              className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60"
            >
              {gapLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {gapLoading ? 'Reviewing...' : 'Find Story Gaps'}
            </button>
          </div>

          {gapError && (
            <p className="rounded-xl bg-[#FDF0EC] px-4 py-2.5 text-xs text-[#9C4221]">{gapError}</p>
          )}

          {gapResult && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#EAE1D5] bg-[#FBF8F3] p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#A44E24]">
                  Missing Details
                </p>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#3B261C]">
                  {(gapResult.missing_details || []).map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-[#EAE1D5] bg-[#FFF8F2] p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#5B3A29]">
                  Questions to Ask Next Call
                </p>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#3B261C]">
                  {(gapResult.follow_up_questions || []).map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
