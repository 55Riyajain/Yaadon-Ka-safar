
import { useState } from 'react';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { Button } from '../Button';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';

const SAMPLE_QUESTIONS = [
  'Who are the grandparents in our family tree?',
  'Which family members live in the same city?',
  'Who are the cousins linked in our tree?',
];

export function FamilyAiPanel({ memberCount = 0 }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleAsk = async (qText) => {
    const q = (qText ?? question).trim();
    if (q.length < 2) return;
    setQuestion(q);
    setError('');
    setResult(null);

    if (!hasAccessToken()) {
      setError(
        'Questions about your family tree are unavailable right now.'
      );
      return;
    }
    setLoading(true);
    const res = await sarvamApi.askFamilyTreeAi(q, 'en-IN');
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Could not answer your question right now.');
      return;
    }
    setResult(res.data);
  };

  return (
    <div className="rounded-3xl bg-warm-white border border-beige-border p-5 sm:p-6 shadow-[0_4px_20px_-10px_rgba(43,31,22,0.1)] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl text-plum-ink font-medium flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-lavender" />
            Ask Family Tree AI
          </h2>
          <p className="text-xs text-taupe mt-0.5">
            Answers are strictly grounded in your{' '}
            <span className="tabular-nums font-medium">{memberCount}</span> verified family tree records from your saved family tree.
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about relationships, generations, birth dates, or cities…"
          className="flex-1 px-4 py-2.5 rounded-xl bg-ivory border border-beige-border text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender outline-none"
        />
        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={loading || question.trim().length < 2}
          className="!bg-lavender hover:!bg-lavender-hover shrink-0"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Ask Tree
        </Button>
      </form>

      <div className="flex flex-wrap gap-2">
        {SAMPLE_QUESTIONS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => handleAsk(sample)}
            className="px-3 py-1.5 rounded-lg bg-beige/70 hover:bg-lavender-soft border border-beige-border text-[11px] text-umber hover:text-plum-ink transition-colors cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
          {error}
        </p>
      )}

      {result && (
        <div className="rounded-2xl bg-lavender-soft/65 border border-lavender-border p-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-lavender font-medium">
            {result.prism_used && (
              <span className="px-2 py-0.5 rounded-md bg-warm-white border border-lavender-border">
                Intent: {String(result.intent || '').replace(/_/g, ' ')}
              </span>
            )}
            <span className="text-taupe tabular-nums">
              Checked {result.total_members} members · {result.total_relationships} relationships
            </span>
          </div>
          <p className="text-sm text-plum-ink leading-relaxed whitespace-pre-line">
            {result.answer}
          </p>
        </div>
      )}
    </div>
  );
}

export default FamilyAiPanel;
