import { useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export function SaveDeleteBar({
  saved = false,
  onSave,
  onDelete,
  saveLabel,
  savedLabel,
  deleteLabel,
  compact = false,
  className = '',
}) {
  const { t } = useLanguage();
  const [confirming, setConfirming] = useState(false);

  if (!onSave && !onDelete) return null;

  const sizeCls = compact ? 'px-2 py-1 text-[11px] gap-1' : 'px-2.5 py-1.5 text-xs gap-1.5';
  const iconCls = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';

  return (
    <div
      className={`flex items-center justify-between gap-2 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {onSave ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSave();
          }}
          aria-pressed={Boolean(saved)}
          className={`inline-flex items-center rounded-md border font-medium transition-colors cursor-pointer whitespace-nowrap ${sizeCls} ${
            saved
              ? 'border-lavender-border bg-lavender-soft text-lavender'
              : 'border-beige-border bg-warm-white text-umber hover:border-sand-strong hover:text-espresso'
          }`}
        >
          <Bookmark className={iconCls} fill={saved ? 'currentColor' : 'none'} />
          <span>{saved ? savedLabel || t('common.saved') : saveLabel || t('common.save')}</span>
        </button>
      ) : (
        <span />
      )}

      {onDelete && (
        confirming ? (
          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
                setConfirming(false);
              }}
              className={`rounded-md bg-[#B91C1C] font-medium text-white hover:bg-[#991B1B] transition-colors cursor-pointer whitespace-nowrap ${sizeCls}`}
            >
              {t('common.confirm')}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setConfirming(false);
              }}
              className={`rounded-md border border-beige-border bg-warm-white font-medium text-umber hover:text-espresso transition-colors cursor-pointer whitespace-nowrap ${sizeCls}`}
            >
              {t('common.cancel')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setConfirming(true);
            }}
            className={`ml-auto inline-flex items-center rounded-md border border-beige-border bg-warm-white font-medium text-umber hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors cursor-pointer whitespace-nowrap ${sizeCls}`}
          >
            <Trash2 className={iconCls} />
            <span>{deleteLabel || t('common.delete')}</span>
          </button>
        )
      )}
    </div>
  );
}

export default SaveDeleteBar;
