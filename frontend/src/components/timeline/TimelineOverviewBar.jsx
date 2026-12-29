import { CalendarClock, Clock, History, Milestone } from 'lucide-react';

export function TimelineOverviewBar({ overview }) {
  const rangeHint =
    overview?.earliestYear && overview?.latestYear
      ? `${overview.earliestYear} – ${overview.latestYear}`
      : 'Add events to begin';

  const cards = [
    {
      label: 'Family Events',
      value: overview?.totalEvents ?? 0,
      hint: 'All saved moments',
      icon: CalendarClock,
      tone: 'bg-lavender-soft text-lavender border-lavender-border',
    },
    {
      label: 'Big Moments',
      value: overview?.totalMilestones ?? 0,
      hint: 'Special life events',
      icon: Milestone,
      tone: 'bg-apricot/75 text-sienna border-apricot-deep/70',
    },
    {
      label: 'Years Covered',
      value: overview?.yearsCovered ?? 0,
      hint: rangeHint,
      icon: History,
      tone: 'bg-beige text-chestnut border-beige-border',
    },
    {
      label: 'Recently Added',
      value: overview?.recentEventsCount ?? 0,
      hint: 'Last 30 days',
      icon: Clock,
      tone: 'bg-lavender-soft/75 text-plum-ink border-lavender-border',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-2xl bg-warm-white border border-beige-border px-4 py-4 sm:px-5 shadow-[0_2px_14px_-8px_rgba(43,31,22,0.1)] flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-taupe leading-snug">
                {card.label}
              </span>
              <span
                className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 ${card.tone}`}
              >
                <Icon className="w-4 h-4" />
              </span>
            </div>
            <p className="font-serif text-2xl sm:text-3xl font-medium text-plum-ink tabular-nums">
              {card.value}
            </p>
            <p className="text-[11px] text-taupe truncate tabular-nums">{card.hint}</p>
          </div>
        );
      })}
    </div>
  );
}

export default TimelineOverviewBar;
