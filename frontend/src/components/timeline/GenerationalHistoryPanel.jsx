import { useMemo, useState } from 'react';
import { Calendar, Loader2, Sparkles } from 'lucide-react';
import { Button } from '../Button';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';
import { CATEGORY_STYLE, formatEventDate, GENERATION_GROUPS } from './timelineUtils';

export function GenerationalHistoryPanel({ events = [], onSelectEvent }) {
  const [selectedGen, setSelectedGen] = useState('All');
  const [summarizing, setSummarizing] = useState(false);
  const [summaryResult, setSummaryResult] = useState(null);
  const [summaryError, setSummaryError] = useState('');

  const columns = useMemo(() => {
    const groups = GENERATION_GROUPS.map((gen) => ({
      generation: gen,
      events: events
        .filter((ev) => (ev.generation || '').toLowerCase() === gen.toLowerCase())
        .sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || '')),
    }));
    const shared = events
      .filter((ev) => !ev.generation)
      .sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
    if (shared.length > 0) {
      groups.push({ generation: 'Shared Family Events', events: shared });
    }
    return selectedGen === 'All'
      ? groups
      : groups.filter((g) => g.generation === selectedGen);
  }, [events, selectedGen]);

  const handleSummarize = async () => {
    setSummaryError('');
    setSummaryResult(null);
    if (!hasAccessToken()) {
      setSummaryError('Summary is unavailable right now. Please try again later.');
      return;
    }
    const targetEvents =
      selectedGen === 'All' || selectedGen === 'Shared Family Events'
        ? events
        : events.filter((e) => e.generation === selectedGen);
    if (targetEvents.length === 0) {
      setSummaryError('Add events for this group first to make a summary.');
      return;
    }

    setSummarizing(true);
    const res = await sarvamApi.summarizeTimelineMilestones(
      targetEvents.map((e) => e.id),
      'en-IN',
      selectedGen === 'All' || selectedGen === 'Shared Family Events' ? '' : selectedGen
    );
    setSummarizing(false);
    if (!res.ok || !res.data) {
      setSummaryError(res.error || 'Could not summarize milestones right now.');
      return;
    }
    setSummaryResult(res.data);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['All', ...GENERATION_GROUPS].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGen(g)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedGen === g
                  ? 'bg-lavender text-white'
                  : 'bg-beige text-umber hover:bg-lavender-soft hover:text-plum-ink'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleSummarize}
          disabled={summarizing || events.length === 0}
          className="shrink-0"
        >
          {summarizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          Sum Up Big Moments
        </Button>
      </div>

      {summaryError && (
        <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-4 py-2.5">
          {summaryError}
        </p>
      )}

      {summaryResult && (
        <div className="rounded-2xl bg-lavender-soft/65 border border-lavender-border p-4 sm:p-5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-lavender font-medium">
            <span>Summary by Date</span>
            <span className="tabular-nums text-taupe">
              {summaryResult.earliest_date} → {summaryResult.latest_date} ({summaryResult.events_count} events)
            </span>
          </div>
          <p className="text-sm text-plum-ink leading-relaxed whitespace-pre-line">
            {summaryResult.summary}
          </p>
        </div>
      )}

      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        {columns.map((col) => (
          <div
            key={col.generation}
            className="rounded-2xl bg-warm-white border border-beige-border p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-beige-border pb-2.5">
              <h3 className="font-serif text-base font-medium text-plum-ink">
                {col.generation}
              </h3>
              <span className="text-[11px] text-taupe tabular-nums">
                {col.events.length} {col.events.length === 1 ? 'event' : 'events'}
              </span>
            </div>

            {col.events.length === 0 ? (
              <p className="text-xs text-taupe italic py-4 text-center">
                No events added for this group yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {col.events.map((ev) => (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onSelectEvent?.(ev.id)}
                      className="w-full text-left rounded-xl bg-ivory border border-beige-border p-3 hover:border-lavender transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                            CATEGORY_STYLE[ev.category] || CATEGORY_STYLE.Other
                          }`}
                        >
                          {ev.category}
                        </span>
                        <span className="text-[11px] text-taupe tabular-nums inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {ev.year}
                        </span>
                      </div>
                      <p className="font-serif text-sm font-medium text-plum-ink truncate">
                        {ev.title}
                      </p>
                      <p className="text-[11px] text-umber line-clamp-2">
                        {ev.description || formatEventDate(ev.eventDate)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default GenerationalHistoryPanel;
