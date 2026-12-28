import { useMemo, useState } from 'react';
import { LayoutGrid, List, Search, X } from 'lucide-react';
import { Button } from '../components/Button';
import { MemoryCard } from '../components/MemoryCard';
import { MEMORY_CATEGORIES } from '../data/memories';

export function MemoryLibrary({ memories, members, onToggleFavorite }) {
  const [search, setSearch] = useState('');
  const [selectedMember, setSelectedMember] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('grid');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = memories.filter((m) => {
      if (selectedMember !== 'All' && m.memberName !== selectedMember) return false;
      if (selectedCategory !== 'All' && m.category !== selectedCategory) return false;
      if (sortBy === 'favorites' && !m.isFavorite) return false;
      if (!q) return true;
      return (
        (m.title || '').toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.memberName || '').toLowerCase().includes(q) ||
        (m.location || '').toLowerCase().includes(q) ||
        (m.language || '').toLowerCase().includes(q) ||
        String(m.year || '').includes(q)
      );
    });

    return [...list].sort((a, b) =>
      sortBy === 'oldest' ? a.year - b.year : b.year - a.year
    );
  }, [memories, search, selectedMember, selectedCategory, sortBy]);

  const memberNames = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set([...members.map((m) => m.name), ...memories.map((m) => m.memberName)].filter(Boolean))
      ),
    ],
    [members, memories]
  );

  const resetFilters = () => {
    setSearch('');
    setSelectedMember('All');
    setSelectedCategory('All');
    setSortBy('newest');
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Memory Library
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5">
            Explore <span className="tabular-nums">{memories.length}</span> saved stories, recipes, letters, and recordings.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-parchment border border-sand-border self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              viewMode === 'grid' ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              viewMode === 'list' ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            List
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="card-heirloom rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-taupe absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search memory title, description, city, or year…"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-taupe hover:text-espresso cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by family member"
              value={selectedMember}
              onChange={(e) => setSelectedMember(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            >
              {memberNames.map((name) => (
                <option key={name} value={name}>
                  {name === 'All' ? 'All Family Members' : name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Sort memories"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            >
              <option value="newest">Sort: Newest first</option>
              <option value="oldest">Sort: Oldest first</option>
              <option value="favorites">Favorites only</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['All', ...MEMORY_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-chestnut text-warm-white'
                  : 'bg-parchment text-umber hover:bg-linen hover:text-espresso'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-taupe">
        <span className="tabular-nums">
          Showing {filtered.length} of {memories.length} memories
        </span>
        {(search || selectedMember !== 'All' || selectedCategory !== 'All' || sortBy !== 'newest') && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-sienna font-medium hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        )}
      </div>

      {memories.length === 0 ? (
        <div className="card-heirloom rounded-2xl py-16 px-6 text-center">
          <p className="font-serif text-2xl text-espresso">No memories yet</p>
          <p className="text-sm text-umber mt-2 max-w-md mx-auto">
            Your saved voice recordings, transcripts, and stories will appear here once recorded or loaded from your backend.
          </p>
          <div className="mt-6 flex justify-center">
            <Button to="/record" variant="primary" size="md">
              Record First Memory
            </Button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card-heirloom rounded-2xl py-16 px-6 text-center">
          <p className="font-serif text-2xl text-espresso">No memories found</p>
          <p className="text-sm text-umber mt-2">
            Try adjusting your search or filter to rediscover another family story.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="subtle" size="md" onClick={resetFilters}>
              Show All Memories
            </Button>
            <Button to="/record" variant="primary" size="md">
              Record a Memory
            </Button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((memory) => (
            <MemoryCard
              key={memory.id}
              memory={memory}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((memory) => (
            <MemoryCard
              key={memory.id}
              memory={memory}
              onToggleFavorite={onToggleFavorite}
              variant="list"
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default MemoryLibrary;
