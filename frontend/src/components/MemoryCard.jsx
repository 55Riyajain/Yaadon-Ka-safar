import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Heart, Mic } from 'lucide-react';
import { formatDuration } from '../data/memories';

export function MemoryCard({ memory, onToggleFavorite, variant = 'grid' }) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(memory.imageUrl) && !imgError;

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
                <span>{memory.category}</span>
                <span aria-hidden="true">·</span>
                <span>{memory.language}</span>
              </div>
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(memory.id)}
                  aria-label={memory.isFavorite ? 'Remove favorite' : 'Save favorite'}
                  className={`p-1.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    memory.isFavorite
                      ? 'text-sienna bg-apricot'
                      : 'text-taupe hover:text-sienna hover:bg-parchment'
                  }`}
                >
                  <Heart className="w-4 h-4" fill={memory.isFavorite ? 'currentColor' : 'none'} />
                </button>
              )}
            </div>

            <Link to={`/memories/${memory.id}`} className="group block">
              <h3 className="font-serif text-xl text-espresso group-hover:text-sienna transition-colors leading-snug">
                {memory.title}
              </h3>
            </Link>
            <p className="text-sm text-umber/85 mt-1.5 line-clamp-2 leading-relaxed">
              {memory.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-sand-border/80 text-xs text-taupe">
            <span>
              Told by <strong className="font-medium text-umber">{memory.memberName}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              {memory.hasAudio && <Mic className="w-3.5 h-3.5 text-sienna" />}
              {formatDuration(memory.durationSec)}
            </span>
          </div>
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
        {onToggleFavorite && (
          <button
            type="button"
            onClick={() => onToggleFavorite(memory.id)}
            aria-label={memory.isFavorite ? 'Remove favorite' : 'Save favorite'}
            className={`absolute top-3 right-3 h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              memory.isFavorite
                ? 'bg-warm-white/95 text-sienna shadow-sm'
                : 'bg-espresso/45 text-warm-white hover:bg-espresso/65'
            }`}
          >
            <Heart className="w-4 h-4" fill={memory.isFavorite ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-taupe mb-2">
            <span className="tabular-nums font-medium text-umber">{memory.date}</span>
            <span aria-hidden="true">·</span>
            <span>{memory.category}</span>
            <span aria-hidden="true">·</span>
            <span>{memory.language}</span>
          </div>

          <Link to={`/memories/${memory.id}`} className="block group">
            <h3 className="font-serif text-xl text-espresso group-hover:text-sienna transition-colors leading-snug">
              {memory.title}
            </h3>
          </Link>

          <p className="text-sm text-umber/85 mt-2 line-clamp-2 leading-relaxed">
            {memory.description}
          </p>
        </div>

        <div className="pt-3 border-t border-sand-border/80 flex items-center justify-between gap-2 text-xs text-taupe">
          <span className="truncate">{memory.memberName}</span>
          <Link
            to={`/memories/${memory.id}`}
            className="text-chestnut font-medium hover:text-sienna transition-colors whitespace-nowrap shrink-0"
          >
            Read story
          </Link>
        </div>
      </div>
    </article>
  );
}

export default MemoryCard;
