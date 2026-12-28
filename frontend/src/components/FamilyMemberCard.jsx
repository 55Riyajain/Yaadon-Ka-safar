import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export function FamilyMemberCard({ member, memories = [] }) {
  const [imgError, setImgError] = useState(false);
  const showAvatar = Boolean(member.avatarUrl) && !imgError;

  return (
    <article className="card-heirloom rounded-2xl p-6 flex flex-col gap-5">
      <div className="flex items-start gap-4">
        {showAvatar ? (
          <img
            src={member.avatarUrl}
            alt={member.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-14 w-14 rounded-full object-cover shrink-0 border border-sand-border bg-parchment"
          />
        ) : (
          <div
            className="h-14 w-14 rounded-full shrink-0 flex items-center justify-center font-serif text-lg font-medium text-espresso"
            style={{ backgroundColor: member.avatarBg || '#D8BFA8' }}
          >
            {member.initials}
          </div>
        )}

        <div className="min-w-0">
          <h3 className="font-serif text-xl text-espresso leading-snug truncate">
            {member.name}
          </h3>
          <p className="text-xs text-sienna font-medium mt-0.5">{member.relation}</p>
          <p className="text-xs text-taupe mt-1 tabular-nums">
            {member.role} · Born {member.birthYear} · {member.location}
          </p>
        </div>
      </div>

      <p className="text-sm text-umber/90 leading-relaxed">{member.bio}</p>

      {/* Saved memories belonging to this family member */}
      <div className="pt-4 border-t border-sand-border/80 mt-auto space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-taupe">Saved Memories</span>
          <span className="tabular-nums font-medium text-espresso">{memories.length}</span>
        </div>

        {memories.length === 0 ? (
          <p className="text-xs text-taupe italic">No memories recorded yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {memories.slice(0, 3).map((mem) => (
              <li key={mem.id}>
                <Link
                  to={`/memories/${mem.id}`}
                  className="flex items-center justify-between gap-2 text-xs text-chestnut hover:text-sienna transition-colors group"
                >
                  <span className="truncate group-hover:underline">{mem.title}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-taupe shrink-0">
                    {mem.year}
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export default FamilyMemberCard;
