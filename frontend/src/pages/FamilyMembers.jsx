import { useMemo, useState } from 'react';
import { Copy, UserPlus, X } from 'lucide-react';
import { Button } from '../components/Button';
import { FamilyMemberCard } from '../components/FamilyMemberCard';

const GENERATIONS = ['All', 'Grandparents', 'Parents', 'Younger Generation'];

export function FamilyMembers({ members, memories, spaceName, onAddMember, onShowToast }) {
  const [generation, setGeneration] = useState('All');
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [gen, setGen] = useState('Parents');
  const [role, setRole] = useState('Contributor');
  const [location, setLocation] = useState('');
  const [birthYear, setBirthYear] = useState('1982');
  const [email, setEmail] = useState('');
  const [bio, setBio] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(
    () => (generation === 'All' ? members : members.filter((m) => m.generation === generation)),
    [members, generation]
  );

  const handleCopyInvite = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.origin + '/signup').catch(() => {});
    }
    onShowToast?.('Family invite link copied');
  };

  const handleAdd = (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter the family member’s name.');
      return;
    }
    setError('');
    onAddMember({
      name: name.trim(),
      relation: relation.trim() || 'Family Relative',
      generation: gen,
      role,
      location: location.trim(),
      birthYear: parseInt(birthYear, 10) || 1982,
      email: email.trim(),
      bio: bio.trim(),
    });
    setName('');
    setRelation('');
    setLocation('');
    setEmail('');
    setBio('');
    setShowModal(false);
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Family Members
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5">
            Profiles and saved memories across <span className="tabular-nums">{members.length}</span> members of {spaceName || 'your family space'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="md" onClick={handleCopyInvite}>
            <Copy className="w-4 h-4 text-taupe" />
            Copy Invite Link
          </Button>
          <Button variant="secondary" size="md" onClick={() => setShowModal(true)}>
            <UserPlus className="w-4 h-4" />
            Add Member
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {GENERATIONS.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGeneration(g)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              generation === g
                ? 'bg-chestnut text-warm-white'
                : 'bg-parchment text-umber hover:bg-linen hover:text-espresso'
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {members.length === 0 ? (
        <div className="card-heirloom rounded-2xl py-16 px-6 text-center">
          <p className="font-serif text-2xl text-espresso">No family members yet</p>
          <p className="text-sm text-umber mt-2 max-w-md mx-auto">
            Add relatives to organize recordings and filter stories by storyteller.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="primary" size="md" onClick={() => setShowModal(true)}>
              <UserPlus className="w-4 h-4" />
              Add First Member
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((member) => {
            const memberMemories = memories.filter(
              (m) => m.memberId === member.id || m.memberName === member.name
            );
            return (
              <FamilyMemberCard
                key={member.id}
                member={member}
                memories={memberMemories}
              />
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso/40 backdrop-blur-[1px]">
          <div className="w-full max-w-lg card-heirloom rounded-3xl p-6 sm:p-8 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              aria-label="Close modal"
              className="absolute top-5 right-5 p-2 rounded-lg text-taupe hover:text-espresso hover:bg-parchment cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h2 className="font-serif text-2xl text-espresso font-medium">Add Family Member</h2>
            <p className="text-sm text-umber mt-1 mb-6">
              Add a relative so you can tag and browse all their recorded stories.
            </p>

            <form onSubmit={handleAdd} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="m-name" className="block text-xs font-medium text-espresso mb-1">
                    Full Name
                  </label>
                  <input
                    id="m-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Full Name"
                    className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="m-rel" className="block text-xs font-medium text-espresso mb-1">
                    Relation
                  </label>
                  <input
                    id="m-rel"
                    type="text"
                    value={relation}
                    onChange={(e) => setRelation(e.target.value)}
                    placeholder="e.g., Maternal Aunt (Mausi)"
                    className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="m-gen" className="block text-xs font-medium text-espresso mb-1">
                    Generation
                  </label>
                  <select
                    id="m-gen"
                    value={gen}
                    onChange={(e) => setGen(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                  >
                    <option value="Grandparents">Grandparents</option>
                    <option value="Parents">Parents</option>
                    <option value="Younger Generation">Younger Gen</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="m-role" className="block text-xs font-medium text-espresso mb-1">
                    Role
                  </label>
                  <select
                    id="m-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                  >
                    <option value="Storyteller">Storyteller</option>
                    <option value="Contributor">Contributor</option>
                    <option value="Listener">Listener</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="m-year" className="block text-xs font-medium text-espresso mb-1">
                    Birth Year
                  </label>
                  <input
                    id="m-year"
                    type="number"
                    value={birthYear}
                    onChange={(e) => setBirthYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso tabular-nums focus:border-sienna outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="m-loc" className="block text-xs font-medium text-espresso mb-1">
                    City
                  </label>
                  <input
                    id="m-loc"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Lucknow, India"
                    className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="m-email" className="block text-xs font-medium text-espresso mb-1">
                    Email
                  </label>
                  <input
                    id="m-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="m-bio" className="block text-xs font-medium text-espresso mb-1">
                  Short Bio
                </label>
                <textarea
                  id="m-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none resize-none"
                />
              </div>

              {error && (
                <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2">
                  {error}
                </p>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <Button variant="subtle" size="sm" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Save Member
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default FamilyMembers;
