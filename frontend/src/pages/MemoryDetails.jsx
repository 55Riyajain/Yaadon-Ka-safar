import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, Pause, Play, Share2, Trash2, Volume2 } from 'lucide-react';
import { Button } from '../components/Button';
import { MemoryCard } from '../components/MemoryCard';
import { formatDuration } from '../data/memories';

const WAVE_BARS = [
  0.35, 0.6, 0.45, 0.85, 0.68, 0.92, 0.5, 0.78, 0.58, 0.88, 0.62, 0.4,
  0.76, 0.95, 0.52, 0.7, 0.42, 0.86, 0.64, 0.48, 0.8, 0.58, 0.9, 0.46,
];

export function MemoryDetails({ memories, onToggleFavorite, onDeleteMemory, onShowToast }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const memory = memories.find((m) => m.id === id) || memories[0];

  const [tab, setTab] = useState('story');
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    setIsPlaying(false);
    setElapsed(0);
    setTab('story');
  }, [id]);

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return undefined;
    }
    const maxSec = Math.max(memory?.durationSec || 60, 30);
    timerRef.current = window.setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= maxSec) {
          setIsPlaying(false);
          return maxSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [isPlaying, memory?.durationSec]);

  if (!memory) {
    return (
      <div className="card-heirloom rounded-2xl p-12 text-center">
        <h1 className="font-serif text-2xl text-espresso">Memory not found</h1>
        <Button to="/library" variant="primary" size="md" className="mt-5">
          Return to Library
        </Button>
      </div>
    );
  }

  const maxDuration = Math.max(memory.durationSec || 60, 30);
  const progress = elapsed / maxDuration;
  const related = memories.filter((m) => m.id !== memory.id).slice(0, 3);

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    onShowToast?.('Memory link copied');
  };

  const handleDelete = () => {
    onDeleteMemory(memory.id);
    navigate('/library');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/library"
          className="inline-flex items-center gap-2 text-sm text-umber hover:text-espresso transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Library
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(memory.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              memory.isFavorite
                ? 'bg-apricot border-sienna/40 text-sienna'
                : 'bg-warm-white border-sand-border text-umber hover:border-sand-strong'
            }`}
          >
            <Heart className="w-3.5 h-3.5" fill={memory.isFavorite ? 'currentColor' : 'none'} />
            {memory.isFavorite ? 'Saved Favorite' : 'Save Favorite'}
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-warm-white border border-sand-border text-umber hover:border-sand-strong cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            Copy Link
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-warm-white border border-sand-border text-[#9E3524] hover:bg-[#FBECE9] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      <article className="card-heirloom rounded-3xl overflow-hidden">
        {memory.imageUrl && (
          <figure className="bg-parchment border-b border-sand-border">
            <img
              src={memory.imageUrl}
              alt={memory.title}
              referrerPolicy="no-referrer"
              className="aspect-[16/9] max-h-[460px] w-full object-cover"
            />
            {memory.imageCaption && (
              <figcaption className="px-6 sm:px-10 py-3 text-xs font-serif italic text-taupe">
                {memory.imageCaption}
              </figcaption>
            )}
          </figure>
        )}

        <div className="p-6 sm:p-10 lg:p-12 space-y-8">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-taupe mb-3">
              <span className="tabular-nums font-medium text-umber">{memory.date}</span>
              <span aria-hidden="true">·</span>
              <span>{memory.category}</span>
              <span aria-hidden="true">·</span>
              <span>{memory.language}</span>
              <span aria-hidden="true">·</span>
              <span>{memory.location}</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-espresso font-medium leading-[1.12]">
              {memory.title}
            </h1>
          </div>

          {/* Interactive Audio Player */}
          {memory.hasAudio && (
            <div className="rounded-2xl bg-parchment border border-sand-border p-5 sm:p-6">
              <div className="flex items-center gap-2 text-sm text-umber mb-4">
                <Volume2 className="w-4 h-4 text-sienna" />
                <span className="font-medium">Voice Recording</span>
                <span aria-hidden="true" className="text-sand-strong">·</span>
                <span className="text-taupe">{memory.memberName}</span>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause recording' : 'Play recording'}
                  className="h-12 w-12 rounded-full bg-chestnut text-warm-white hover:bg-chestnut-hover flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1 h-11">
                    {WAVE_BARS.map((h, i) => {
                      const ratio = i / WAVE_BARS.length;
                      return (
                        <button
                          key={i}
                          type="button"
                          aria-label={`Jump to ${Math.round(ratio * 100)}%`}
                          onClick={() => setElapsed(Math.round(ratio * maxDuration))}
                          className={`flex-1 rounded-full transition-colors cursor-pointer ${
                            ratio <= progress ? 'bg-sienna' : 'bg-sand-strong/70 hover:bg-taupe/60'
                          }`}
                          style={{ height: `${Math.round(h * 100)}%` }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-xs text-taupe tabular-nums mt-2">
                    <span>{formatDuration(elapsed)}</span>
                    <span>Audio playback · {formatDuration(maxDuration)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Reading & Transcript Tabs */}
          <div className="grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-8 space-y-6">
              <div className="inline-flex p-1 rounded-xl bg-parchment border border-sand-border">
                <button
                  type="button"
                  onClick={() => setTab('story')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    tab === 'story' ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
                  }`}
                >
                  Written Story
                </button>
                <button
                  type="button"
                  onClick={() => setTab('transcript')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    tab === 'transcript' ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
                  }`}
                >
                  Transcript ({(memory.transcript || []).length})
                </button>
              </div>

              {tab === 'story' ? (
                <div className="space-y-5 max-w-[66ch] text-base text-espresso/90 leading-[1.8]">
                  {(memory.story || (memory.description ? [memory.description] : [])).map((para, i) => (
                    <p key={i} className={i === 0 ? 'story-dropcap' : ''}>
                      {para}
                    </p>
                  ))}
                  {memory.description && (
                    <blockquote className="my-7 py-5 border-y border-sand-border font-serif italic text-xl text-chestnut leading-relaxed">
                      {memory.description}
                    </blockquote>
                  )}
                </div>
              ) : (memory.transcript || []).length === 0 ? (
                <p className="text-sm text-taupe">
                  No voice transcript is attached to this written memory yet.
                </p>
              ) : (
                <div className="divide-y divide-sand-border/80">
                  {(memory.transcript || []).map((line, idx) => (
                    <div key={idx} className="py-4 first:pt-0 grid grid-cols-[58px_1fr] gap-4">
                      <span className="text-xs font-medium tabular-nums text-sienna pt-1">
                        {line.time}
                      </span>
                      <div>
                        <p className="text-xs font-medium text-umber mb-1">{line.speaker}</p>
                        <p className="text-sm sm:text-base text-espresso leading-relaxed">
                          {line.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <aside className="lg:col-span-4 lg:pl-6 lg:border-l border-sand-border">
              <dl className="divide-y divide-sand-border/80 text-sm">
                <div className="pb-3">
                  <dt className="text-xs text-taupe">Storyteller</dt>
                  <dd className="font-medium text-espresso mt-0.5">{memory.memberName}</dd>
                  <dd className="text-xs text-umber">{memory.relation}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-taupe">Recorded By</dt>
                  <dd className="font-medium text-espresso mt-0.5">{memory.recordedBy}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-taupe">Language & Place</dt>
                  <dd className="font-medium text-espresso mt-0.5">
                    {memory.language} · {memory.location}
                  </dd>
                </div>
                <div className="pt-3">
                  <dt className="text-xs text-taupe mb-1">Tags</dt>
                  <dd className="text-xs text-umber">{(memory.tags || []).join(' · ')}</dd>
                </div>
              </dl>
            </aside>
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="space-y-5">
          <h2 className="font-serif text-2xl text-espresso font-medium">More Family Stories</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {related.map((item) => (
              <MemoryCard
                key={item.id}
                memory={item}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default MemoryDetails;
