import { Link } from 'react-router-dom';
import { CalendarClock, ImagePlus, Mic, UserPlus } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

const ICON_MAP = {
  photo: { icon: ImagePlus, cls: 'bg-beige text-umber' },
  memory: { icon: Mic, cls: 'bg-lavender-soft text-lavender' },
  member: { icon: UserPlus, cls: 'bg-apricot/80 text-sienna' },
  event: { icon: CalendarClock, cls: 'bg-ivory border border-beige-border text-lavender' },
};

export function RecentActivityCard({ activities = [], loading = false }) {
  const { t } = useLanguage();
  return (
    <section className="flex h-full flex-col rounded-xl border border-beige-border bg-warm-white p-6">
      <div className="mb-4">
        <h2 className="font-serif text-lg font-medium text-plum-ink">
          {t('dashboard.activityTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-taupe">
          {t('dashboard.activitySub')}
        </p>
      </div>

      {loading ? (
        <div className="space-y-3.5">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-start gap-3">
              <div className="mt-0.5 h-8 w-8 shrink-0 animate-pulse rounded-lg bg-beige" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-beige" />
                <div className="h-3 w-1/4 animate-pulse rounded bg-ivory" />
              </div>
            </div>
          ))}
        </div>
      ) : activities.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl bg-ivory px-4 py-8 text-center text-xs text-umber">
          {t('dashboard.noActivity')}
        </div>
      ) : (
        <ul className="space-y-3.5">
          {activities.map((item) => {
            const conf = ICON_MAP[item.type] || ICON_MAP.memory;
            const Icon = conf.icon;
            const inner = (
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${conf.cls}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-plum-ink">
                    <span className="font-semibold">{item.actor}</span>{' '}
                    <span className="text-umber">{item.action}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-taupe">{item.timeAgo}</p>
                </div>
              </div>
            );
            return (
              <li key={item.id}>
                {item.targetRoute && item.targetRoute.startsWith('/') ? (
                  <Link
                    to={item.targetRoute}
                    className="block rounded-xl transition-colors hover:bg-ivory/70"
                  >
                    {inner}
                  </Link>
                ) : (
                  inner
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default RecentActivityCard;
