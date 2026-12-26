export function FamilyMemberCard({ member, memories = [] }) {
  return (
    <article className="card-heirloom rounded-2xl p-5">
      <div className="flex items-center gap-4">
        {member.avatarUrl ? (
          <img
            src={member.avatarUrl}
            alt=""
            className="h-14 w-14 rounded-full object-cover"
          />
        ) : (
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full text-sm font-semibold text-espresso"
            style={{ backgroundColor: member.avatarBg || '#D8BFA8' }}
          >
            {member.initials || member.name?.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <h2 className="truncate font-serif text-xl text-espresso">{member.name}</h2>
          <p className="text-sm text-umber">{member.relation}</p>
        </div>
      </div>
      {member.bio && <p className="mt-4 text-sm leading-relaxed text-umber">{member.bio}</p>}
      <div className="mt-4 flex items-center justify-between border-t border-sand-border pt-3 text-xs text-taupe">
        <span>{member.location}</span>
        <span>{memories.length} {memories.length === 1 ? 'memory' : 'memories'}</span>
      </div>
    </article>
  );
}

export default FamilyMemberCard;