import { Link } from 'react-router-dom';
import { ArrowRight, Cake, HeartHandshake } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export function UpcomingEventsCard({ events = [], loading = false }) {
  const { t } = useLanguage();
  return (
    <section className="flex h-full flex-col rounded-xl border border-beige-border bg-warm-white p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-medium text-plum-ink">
            {t('dashboard.upcomingTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-taupe">
            {t('dashboard.upcomingSub')}
          </p>
        </div>
        <Link
          to="/timeline"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-lavender hover:text-lavender-hover"
        >
          {t('dashboard.manage')}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-xl bg-beige" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-32 animate-pulse rounded bg-beige" />
                  <div className="h-3 w-20 animate-pulse rounded bg-ivory" />
                </div>
              </div>
              <div className="h-6 w-16 animate-pulse rounded-full bg-ivory" />
            </div>
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl bg-ivory px-4 py-8 text-center">
          <Cake className="mb-2 h-5 w-5 text-lavender" />
          <p className="text-xs text-umber">
            {t('dashboard.noUpcoming')}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-beige">
          {events.map((ev) => {
            const isAnniv = String(ev.type || '').toLowerCase().includes('anniv');
            const Icon = isAnniv ? HeartHandshake : Cake;
            const rowContent = (
              <div className="flex w-full items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isAnniv
                        ? 'bg-apricot/75 text-sienna'
                        : 'bg-lavender-soft text-lavender'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-plum-ink">{ev.title}</p>
                    <p className="truncate text-xs text-taupe">{ev.relation || ev.type}</p>
                  </div>
                </div>
                <span className="shrink-0 text-xs text-taupe tabular-nums">
                  {ev.dateLabel}
                </span>
              </div>
            );
            return (
              <li key={ev.id} className="py-3 first:pt-0 last:pb-0">
                {ev.targetRoute && ev.targetRoute.startsWith('/') ? (
                  <Link
                    to={ev.targetRoute}
                    className="block rounded-xl transition-colors hover:bg-ivory/70"
                  >
                    {rowContent}
                  </Link>
                ) : (
                  rowContent
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default UpcomingEventsCard;
