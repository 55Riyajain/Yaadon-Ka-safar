import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mic } from 'lucide-react';
import { formatDuration } from '../data/memories';
import { SaveDeleteBar } from './SaveDeleteBar';

export function TimelineItem({ memory, saved = false, onSave, onDelete }) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(memory.imageUrl) && !imgError;

  return (
    <article className="relative card-heirloom card-heirloom-hover rounded-2xl overflow-hidden grid sm:grid-cols-12 items-stretch">
      <span
        aria-hidden="true"
        className="absolute -left-[31px] sm:-left-[39px] top-7 h-3 w-3 rounded-full bg-sienna ring-4 ring-cream"
      />

      {showImage && (
        <Link
          to={`/memories/${memory.id}`}
          className="sm:col-span-4 aspect-[4/3] sm:aspect-auto bg-parchment overflow-hidden block group"
        >
          <img
            src={memory.imageUrl}
            alt={memory.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>
      )}

      <div
        className={`${
          showImage ? 'sm:col-span-8' : 'sm:col-span-12'
        } p-5 sm:p-6 flex flex-col justify-between gap-4`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-taupe mb-2">
            <span className="tabular-nums font-medium text-sienna">{memory.date}</span>
            <span aria-hidden="true">·</span>
            <span>{memory.location}</span>
            <span aria-hidden="true">·</span>
            <span>{memory.category}</span>
          </div>

          <Link to={`/memories/${memory.id}`} className="group block">
            <h3 className="font-serif text-xl sm:text-2xl text-espresso group-hover:text-sienna transition-colors leading-snug">
              {memory.title}
            </h3>
          </Link>

          <p className="text-sm text-umber/85 mt-2 leading-relaxed">{memory.description}</p>
        </div>

        <div className="pt-3 border-t border-sand-border/80 flex flex-wrap items-center justify-between gap-2 text-xs text-taupe">
          <span className="inline-flex items-center gap-1.5">
            {memory.hasAudio && <Mic className="w-3.5 h-3.5 text-sienna" />}
            <span>{memory.memberName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDuration(memory.durationSec)}</span>
          </span>
          <Link
            to={`/memories/${memory.id}`}
            className="inline-flex items-center gap-1 text-chestnut font-medium hover:text-sienna transition-colors"
          >
            Read story
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {(onSave || onDelete) && (
          <SaveDeleteBar
            compact
            saved={saved}
            onSave={onSave}
            onDelete={onDelete}
            className="pt-2 border-t border-sand-border/60"
          />
        )}
      </div>
    </article>
  );
}

export default TimelineItem;
