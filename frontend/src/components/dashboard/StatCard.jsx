import { Link } from 'react-router-dom';

export function StatCard({ label, value, subtitle, icon: Icon, to, loading = false }) {
  const content = (
    <div className="h-full rounded-xl border border-beige-border bg-warm-white p-5 transition-colors duration-150 hover:border-sand-strong">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-taupe">{label}</p>
          {loading ? (
            <div className="mt-2 h-8 w-14 animate-pulse rounded-md bg-beige" />
          ) : (
            <p className="mt-1.5 font-serif text-3xl font-medium tracking-tight text-plum-ink tabular-nums">
              {value}
            </p>
          )}
        </div>
        {Icon && (
          <Icon className="h-4 w-4 shrink-0 text-taupe mt-0.5" strokeWidth={1.75} />
        )}
      </div>
      {subtitle && <p className="mt-2 text-xs text-taupe">{subtitle}</p>}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block h-full">
        {content}
      </Link>
    );
  }
  return content;
}

export default StatCard;
