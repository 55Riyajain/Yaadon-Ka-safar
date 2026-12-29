import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, BookOpen, Calendar, Trash2, User } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export function RecentMemoriesSection({
  memories = [],
  emptyTitle,
  emptyDescription,
  loading = false,
  onToggleBookmark,
  onDeleteMemory,
}) {
  const { t } = useLanguage();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-medium text-plum-ink">
            {t('dashboard.recentMemTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-taupe">
            {t('dashboard.recentMemSub')}
          </p>
        </div>
        <Link
          to="/library"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-lavender transition-colors hover:text-lavender-hover"
        >
          {t('dashboard.viewAllShort')}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-beige-border bg-warm-white p-4"
            >
              <div className="aspect-[16/10] animate-pulse rounded-xl bg-beige" />
              <div className="mt-4 h-5 w-2/3 animate-pulse rounded bg-beige" />
              <div className="mt-2 h-3 w-full animate-pulse rounded bg-ivory" />
              <div className="mt-4 h-3 w-1/2 animate-pulse rounded bg-ivory" />
            </div>
          ))}
        </div>
      ) : memories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-beige-border bg-warm-white p-8 text-center">
          <BookOpen className="mx-auto mb-2 h-6 w-6 text-lavender" />
          <p className="font-serif text-lg text-plum-ink">{emptyTitle}</p>
          <p className="mt-1 text-xs text-taupe">{emptyDescription}</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {memories.map((memory) => {
            const target = `/memories/${encodeURIComponent(memory.id)}`;
            const isConfirming = confirmDeleteId === memory.id;
            return (
              <article
                key={memory.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-beige-border bg-warm-white transition-colors duration-150 hover:border-sand-strong"
              >
                <Link to={target} className="relative aspect-[16/10] overflow-hidden bg-beige block">
                  {memory.imageUrl ? (
                    <img
                      src={memory.imageUrl}
                      alt={memory.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-beige text-taupe">
                      <BookOpen className="h-7 w-7 opacity-60" />
                    </div>
                  )}
                </Link>

                <div className="flex flex-1 flex-col p-4">
                  <Link to={target} className="block">
                    <h3 className="line-clamp-1 font-serif text-lg font-medium text-plum-ink transition-colors group-hover:text-lavender">
                      {memory.title}
                    </h3>
                    {(memory.description || memory.aiSummary) && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-umber">
                        {memory.aiSummary || memory.description}
                      </p>
                    )}
                  </Link>

                  <div className="mt-auto pt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 border-t border-beige pt-3 text-[11px] text-taupe">
                      <span className="truncate">{memory.memberName || 'Family member'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums shrink-0">{memory.date || memory.year || 'Undated'}</span>
                      {memory.category && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{memory.category}</span>
                        </>
                      )}
                    </div>

                    {(onToggleBookmark || onDeleteMemory) && (
                      <div className="flex items-center justify-between gap-2">
                        {onToggleBookmark && (
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(memory.id)}
                            aria-pressed={Boolean(memory.isBookmarked)}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                              memory.isBookmarked
                                ? 'border-lavender-border bg-lavender-soft text-lavender'
                                : 'border-beige-border bg-warm-white text-umber hover:border-sand-strong hover:text-espresso'
                            }`}
                          >
                            <Bookmark
                              className="h-3 w-3"
                              fill={memory.isBookmarked ? 'currentColor' : 'none'}
                            />
                            {memory.isBookmarked ? t('common.saved') : t('common.save')}
                          </button>
                        )}

                        {onDeleteMemory && (
                          isConfirming ? (
                            <div className="flex items-center gap-1 ml-auto">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteMemory(memory.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-md bg-[#B91C1C] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
                              >
                                {t('common.confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-beige-border bg-warm-white px-2 py-1 text-xs font-medium text-umber hover:text-espresso transition-colors cursor-pointer"
                              >
                                {t('common.cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(memory.id)}
                              className="ml-auto inline-flex items-center gap-1 rounded-md border border-beige-border bg-warm-white px-2.5 py-1 text-xs font-medium text-umber hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              {t('common.delete')}
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default RecentMemoriesSection;
