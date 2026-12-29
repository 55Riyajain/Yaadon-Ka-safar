import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, BookOpen, Heart, Loader2, Mic, Pencil, Volume2 } from 'lucide-react';
import { formatDuration } from '../data/memories';
import { SaveDeleteBar } from './SaveDeleteBar';

export function MemoryCard({
  memory,
  onToggleFavorite,
  onToggleBookmark,
  onDeleteMemory,
  onQuickListen,
  isListening = false,
  variant = 'grid',
}) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(memory.imageUrl) && !imgError;
  const summaryText = memory.aiSummary || memory.description;

  const fallbackCover = (
    <div className="w-full h-full flex flex-col justify-between p-5 bg-gradient-to-br from-[#F3E4D3] via-[#EAD4BC] to-[#DCC0A3] text-[#4A2F1D] select-none">
      <div className="flex items-center justify-between text-xs opacity-75">
        <span>Written Keepsake</span>
        <span className="tabular-nums">{memory.year}</span>
      </div>
      <div className="my-auto py-3">
        <BookOpen className="w-5 h-5 opacity-60 mb-2.5" strokeWidth={1.6} />
        <p className="font-serif text-lg leading-snug line-clamp-2">{memory.title}</p>
      </div>
      <div className="h-px w-10 bg-current opacity-25" />
    </div>
  );

  const actionControls = (
    <div className="flex items-center gap-2 shrink-0">
      {onQuickListen && (
        <button
          type="button"
          onClick={() => onQuickListen(memory)}
          title="Listen aloud"
          aria-label={`Listen to ${memory.title}`}
          className="inline-flex items-center gap-1 text-xs text-umber hover:text-sienna transition-colors cursor-pointer"
        >
          {isListening ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-sienna" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">Listen</span>
        </button>
      )}
      <Link
        to={`/memories/${memory.id}?edit=1`}
        title="Edit memory"
        aria-label={`Edit ${memory.title}`}
        className="text-taupe hover:text-espresso transition-colors"
      >
        <Pencil className="w-3.5 h-3.5" />
      </Link>
    </div>
  );

  if (variant === 'list') {
    return (
      <article className="card-heirloom card-heirloom-hover rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 items-stretch">
        <Link
          to={`/memories/${memory.id}`}
          className="sm:w-44 h-36 sm:h-auto shrink-0 rounded-xl overflow-hidden block bg-parchment"
        >
          {showImage ? (
            <img
              src={memory.imageUrl}
              alt={memory.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            fallbackCover
          )}
        </Link>

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-taupe mb-1.5">
                <span className="tabular-nums font-medium text-umber">{memory.date}</span>
                <span aria-hidden="true">·</span>
                <span>{memory.aiCategory || memory.category}</span>
                <span aria-hidden="true">·</span>
                <span>{memory.language}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onToggleBookmark && (
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(memory.id)}
                    aria-label={memory.isBookmarked ? 'Remove bookmark' : 'Bookmark memory'}
                    className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                      memory.isBookmarked
                        ? 'text-chestnut bg-parchment'
                        : 'text-taupe hover:text-chestnut hover:bg-parchment'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={memory.isBookmarked ? 'currentColor' : 'none'} />
                  </button>
                )}
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(memory.id)}
                    aria-label={memory.isFavorite ? 'Remove favorite' : 'Save favorite'}
                    className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                      memory.isFavorite
                        ? 'text-sienna bg-apricot'
                        : 'text-taupe hover:text-sienna hover:bg-parchment'
                    }`}
                  >
                    <Heart className="w-4 h-4" fill={memory.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                )}
              </div>
            </div>

            <Link to={`/memories/${memory.id}`} className="group block">
              <h3 className="font-serif text-xl text-espresso group-hover:text-sienna transition-colors leading-snug">
                {memory.title}
              </h3>
            </Link>
            <p className="text-sm text-umber/85 mt-1.5 line-clamp-2 leading-relaxed">
              {summaryText}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-sand-border/80 text-xs text-taupe">
            <span className="inline-flex items-center gap-2">
              <span>
                Told by <strong className="font-medium text-umber">{memory.memberName}</strong>
              </span>
              {memory.hasAudio && <Mic className="w-3.5 h-3.5 text-sienna" />}
              <span className="tabular-nums">{formatDuration(memory.durationSec)}</span>
            </span>
            {actionControls}
          </div>
          {(onToggleBookmark || onDeleteMemory) && (
            <SaveDeleteBar
              compact
              saved={Boolean(memory.isBookmarked)}
              onSave={onToggleBookmark ? () => onToggleBookmark(memory.id) : undefined}
              onDelete={onDeleteMemory ? () => onDeleteMemory(memory.id) : undefined}
              className="pt-2 border-t border-sand-border/60"
            />
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="card-heirloom card-heirloom-hover rounded-2xl overflow-hidden flex flex-col h-full">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-parchment">
        <Link to={`/memories/${memory.id}`} className="block w-full h-full group">
          {showImage ? (
            <img
              src={memory.imageUrl}
              alt={memory.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            fallbackCover
          )}
        </Link>
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(memory.id)}
              aria-label={memory.isBookmarked ? 'Remove bookmark' : 'Bookmark memory'}
              className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                memory.isBookmarked
                  ? 'bg-warm-white/95 text-chestnut shadow-sm'
                  : 'bg-espresso/45 text-warm-white hover:bg-espresso/65'
              }`}
            >
              <Bookmark className="w-4 h-4" fill={memory.isBookmarked ? 'currentColor' : 'none'} />
            </button>
          )}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(memory.id)}
              aria-label={memory.isFavorite ? 'Remove favorite' : 'Save favorite'}
              className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                memory.isFavorite
                  ? 'bg-warm-white/95 text-sienna shadow-sm'
                  : 'bg-espresso/45 text-warm-white hover:bg-espresso/65'
              }`}
            >
              <Heart className="w-4 h-4" fill={memory.isFavorite ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-taupe mb-2">
            <span className="tabular-nums font-medium text-umber">{memory.date}</span>
            <span aria-hidden="true">·</span>
            <span>{memory.aiCategory || memory.category}</span>
            <span aria-hidden="true">·</span>
            <span>{memory.language}</span>
          </div>

          <Link to={`/memories/${memory.id}`} className="block group">
            <h3 className="font-serif text-xl text-espresso group-hover:text-sienna transition-colors leading-snug">
              {memory.title}
            </h3>
          </Link>

          <p className="text-sm text-umber/85 mt-2 line-clamp-2 leading-relaxed">
            {summaryText}
          </p>
        </div>

        <div className="pt-3 border-t border-sand-border/80 flex items-center justify-between gap-2 text-xs text-taupe">
          <span className="truncate">
            {memory.memberName}
            {memory.durationSec > 0 ? ` · ${formatDuration(memory.durationSec)}` : ''}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            {onQuickListen ? (
              actionControls
            ) : (
              <Link
                to={`/memories/${memory.id}`}
                className="text-chestnut font-medium hover:text-sienna transition-colors whitespace-nowrap"
              >
                Read story
              </Link>
            )}
          </div>
        </div>
        {(onToggleBookmark || onDeleteMemory) && (
          <SaveDeleteBar
            compact
            saved={Boolean(memory.isBookmarked)}
            onSave={onToggleBookmark ? () => onToggleBookmark(memory.id) : undefined}
            onDelete={onDeleteMemory ? () => onDeleteMemory(memory.id) : undefined}
            className="pt-2 border-t border-sand-border/60"
          />
        )}
      </div>
    </article>
  );
}

export default MemoryCard;
