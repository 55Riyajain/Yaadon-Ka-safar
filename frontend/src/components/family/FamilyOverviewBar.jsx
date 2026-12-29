import { Heart, Layers, Sparkles, Users, Baby } from 'lucide-react';

export function FamilyOverviewBar({ overview }) {
  const cards = [
    {
      label: 'Total Family Members',
      value: overview?.totalMembers ?? 0,
      icon: Users,
      tone: 'bg-lavender-soft text-lavender border-lavender-border',
    },
    {
      label: 'Total Generations',
      value: overview?.totalGenerations ?? 0,
      icon: Layers,
      tone: 'bg-beige text-chestnut border-beige-border',
    },
    {
      label: 'Grandparents',
      value: overview?.grandparentsCount ?? 0,
      icon: Sparkles,
      tone: 'bg-apricot/70 text-sienna border-apricot-deep/70',
    },
    {
      label: 'Parents',
      value: overview?.parentsCount ?? 0,
      icon: Heart,
      tone: 'bg-lavender-soft/75 text-lavender border-lavender-border',
    },
    {
      label: 'Children & Grandchildren',
      value: overview?.childrenGrandchildrenCount ?? 0,
      icon: Baby,
      tone: 'bg-beige/90 text-plum-ink border-beige-border',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-2xl bg-warm-white border border-beige-border px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_2px_12px_-6px_rgba(43,31,22,0.09)] flex flex-col gap-2"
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
          </div>
        );
      })}
    </div>
  );
}

export default FamilyOverviewBar;
