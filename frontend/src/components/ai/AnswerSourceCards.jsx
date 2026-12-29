import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Users,
} from 'lucide-react';

function isSafeMediaUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^https?:\/\//i.test(url.trim()) || url.trim().startsWith('/');
}

function getSourceBadge(sourceType) {
  switch (sourceType) {
    case 'memory':
      return 'Memory';
    case 'transcript':
      return 'Transcript';
    case 'summary':
      return 'Summary';
    case 'photo':
      return 'Photo';
    case 'document':
      return 'Document';
    case 'member':
      return 'Profile';
    case 'relationship':
      return 'Relationship';
    case 'event':
      return 'Timeline';
    default:
      return 'Record';
  }
}

export function AnswerSourceCards({
  relatedMemories = [],
  relatedPhotos = [],
  relatedMembers = [],
  relatedEvents = [],
  allSources = [],
}) {
  const [showAllRefs, setShowAllRefs] = useState(false);

  const hasAny =
    relatedMemories.length > 0 ||
    relatedPhotos.length > 0 ||
    relatedMembers.length > 0 ||
    relatedEvents.length > 0 ||
    allSources.length > 0;

  if (!hasAny) return null;

  return (
    <div className="mt-3.5 space-y-3 border-t border-beige-border pt-3">
      {/* Related Saved Memories */}
      {relatedMemories.length > 0 && (
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-taupe">
            <BookOpen className="h-3.5 w-3.5 text-lavender" />
            Related Saved Memories
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {relatedMemories.slice(0, 4).map((mem, idx) => (
              <Link
                key={`${mem.source_type}-${mem.source_id}-${idx}`}
                to={`/memories/${encodeURIComponent(mem.source_id)}`}
                className="group rounded-xl border border-beige-border bg-ivory px-3 py-2 transition-colors hover:border-lavender-border hover:bg-lavender-soft"
              >
                <p className="truncate text-[12px] font-medium text-plum-ink group-hover:text-lavender">
                  {mem.title}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-taupe">
                  {mem.member_name ? `${mem.member_name} • ` : ''}
                  {mem.event_year ? mem.event_year : getSourceBadge(mem.source_type)}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Related Family Photographs & Documents */}
      {relatedPhotos.length > 0 && (
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-taupe">
            <ImageIcon className="h-3.5 w-3.5 text-lavender" />
            Related Photographs &amp; Documents
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {relatedPhotos.slice(0, 4).map((ph, idx) => {
              const safeUrl = isSafeMediaUrl(ph.photo_url) ? ph.photo_url : '';
              return (
                <Link
                  key={`${ph.source_type}-${ph.source_id}-${idx}`}
                  to="/gallery"
                  className="group flex items-center gap-2.5 rounded-xl border border-beige-border bg-ivory p-2 transition-colors hover:border-lavender-border hover:bg-lavender-soft"
                >
                  {safeUrl ? (
                    <img
                      src={safeUrl}
                      alt={ph.title}
                      className="h-12 w-12 shrink-0 rounded-lg border border-beige-border object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-beige-border bg-beige text-chestnut">
                      {ph.source_type === 'document' ? (
                        <FileText className="h-5 w-5" />
                      ) : (
                        <ImageIcon className="h-5 w-5" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-plum-ink group-hover:text-lavender">
                      {ph.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-taupe">
                      {getSourceBadge(ph.source_type)}
                      {ph.event_year ? ` • ${ph.event_year}` : ''}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Family Members & Timeline Events */}
      {(relatedMembers.length > 0 || relatedEvents.length > 0) && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {relatedMembers.length > 0 && (
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-taupe">
                <Users className="h-3.5 w-3.5 text-lavender" />
                Family Profiles &amp; Links
              </p>
              <div className="space-y-1">
                {relatedMembers.slice(0, 4).map((member, idx) => (
                  <Link
                    key={`${member.source_type}-${member.source_id}-${idx}`}
                    to="/members"
                    className="block rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-[12px] text-plum-ink transition-colors hover:border-lavender-border hover:bg-lavender-soft hover:text-lavender"
                  >
                    <span className="font-medium">{member.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {relatedEvents.length > 0 && (
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-taupe">
                <CalendarClock className="h-3.5 w-3.5 text-lavender" />
                Timeline Events
              </p>
              <div className="space-y-1">
                {relatedEvents.slice(0, 4).map((ev, idx) => (
                  <Link
                    key={`${ev.source_type}-${ev.source_id}-${idx}`}
                    to="/timeline"
                    className="block rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-[12px] text-plum-ink transition-colors hover:border-lavender-border hover:bg-lavender-soft hover:text-lavender"
                  >
                    <span className="font-medium">{ev.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Expandable full source references */}
      {allSources.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowAllRefs((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-lavender hover:text-lavender-hover"
          >
            {showAllRefs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showAllRefs ? 'Hide' : 'View'} {allSources.length} source{' '}
            {allSources.length === 1 ? 'reference' : 'references'}
          </button>

          {showAllRefs && (
            <ul className="mt-2 space-y-1.5 rounded-xl border border-beige-border bg-ivory p-2.5">
              {allSources.map((src, idx) => (
                <li
                  key={`${src.source_type}-${src.source_id}-${idx}`}
                  className="border-b border-beige-border/70 pb-1.5 last:border-b-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-plum-ink">
                      [{getSourceBadge(src.source_type)}] {src.title}
                    </span>
                    {typeof src.relevance_score === 'number' && src.relevance_score > 0 && (
                      <span className="text-[10px] text-taupe">
                        Match {Math.round(src.relevance_score * 100)}%
                      </span>
                    )}
                  </div>
                  {src.excerpt && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-chestnut">
                      {src.excerpt}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default AnswerSourceCards;
