import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, Images, Trash2 } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export function RecentPhotosSection({
  photos = [],
  loading = false,
  emptyTitle,
  emptyDescription,
  onTogglePhotoFavorite,
  onDeletePhoto,
}) {
  const { t } = useLanguage();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-medium text-plum-ink">
            {t('dashboard.recentPhotosTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-taupe">
            {t('dashboard.recentPhotosSub')}
          </p>
        </div>
        <Link
          to="/gallery"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-lavender transition-colors hover:text-lavender-hover"
        >
          {t('dashboard.openGallery')}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-beige-border bg-warm-white"
            >
              <div className="aspect-square animate-pulse bg-beige" />
              <div className="p-3">
                <div className="h-4 w-3/4 animate-pulse rounded bg-beige" />
                <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-ivory" />
              </div>
            </div>
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-beige-border bg-warm-white p-8 text-center">
          <Images className="mx-auto mb-2 h-6 w-6 text-lavender" />
          <p className="font-serif text-lg text-plum-ink">{emptyTitle}</p>
          <p className="mt-1 text-xs text-taupe">{emptyDescription}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {photos.slice(0, 4).map((photo) => {
            const isConfirming = confirmDeleteId === photo.id;
            return (
              <article
                key={photo.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-beige-border bg-warm-white transition-colors duration-150 hover:border-sand-strong"
              >
                <Link to="/gallery" className="aspect-square overflow-hidden bg-beige block">
                  {photo.imageUrl ? (
                    <img
                      src={photo.restoredImageUrl || photo.imageUrl}
                      alt={photo.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-taupe">
                      <Images className="h-6 w-6 opacity-60" />
                    </div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-3">
                  <Link to="/gallery" className="block">
                    <p className="truncate font-serif text-sm font-medium text-plum-ink group-hover:text-lavender">
                      {photo.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-taupe tabular-nums">
                      {photo.uploadDate || photo.year || photo.photoDate || 'Family Archive'}
                    </p>
                    {photo.memberName && (
                      <p className="mt-0.5 truncate text-[11px] text-umber">
                        {photo.memberName}
                      </p>
                    )}
                  </Link>

                  {(onTogglePhotoFavorite || onDeletePhoto) && (
                    <div className="mt-auto pt-2.5 flex items-center justify-between gap-1.5 border-t border-beige">
                      {onTogglePhotoFavorite && (
                        <button
                          type="button"
                          onClick={() => onTogglePhotoFavorite(photo.id)}
                          aria-pressed={Boolean(photo.isFavorite)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            photo.isFavorite
                              ? 'border-lavender-border bg-lavender-soft text-lavender'
                              : 'border-beige-border bg-warm-white text-umber hover:border-sand-strong hover:text-espresso'
                          }`}
                        >
                          <Bookmark
                            className="h-3 w-3"
                            fill={photo.isFavorite ? 'currentColor' : 'none'}
                          />
                          <span className="truncate">
                            {photo.isFavorite ? t('common.saved') : t('common.save')}
                          </span>
                        </button>
                      )}

                      {onDeletePhoto && (
                        isConfirming ? (
                          <div className="flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePhoto(photo.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-[#B91C1C] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
                            >
                              {t('common.confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-beige-border bg-warm-white px-1.5 py-1 text-[11px] font-medium text-umber hover:text-espresso transition-colors cursor-pointer"
                            >
                              {t('common.cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(photo.id)}
                            aria-label={t('common.delete')}
                            title={t('common.delete')}
                            className="ml-auto inline-flex items-center gap-1 rounded-md border border-beige-border bg-warm-white px-2 py-1 text-[11px] font-medium text-umber hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{t('common.delete')}</span>
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default RecentPhotosSection;
