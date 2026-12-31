import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Clock,
  FolderHeart,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  Mic,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { Button } from '../components/Button';
import { MemoryCard } from '../components/MemoryCard';
import { FamilyIntelligencePanel } from '../components/library/FamilyIntelligencePanel';
import {
  formatRelativeDate,
  getMemoryFullText,
  inferMemoryGeneration,
  LIBRARY_GENERATIONS,
  matchesCollection,
  MEMORY_COLLECTIONS,
} from '../components/library/libraryUtils';
import { formatDuration, MEMORY_CATEGORIES } from '../data/memories';
import { useLanguage } from '../i18n/LanguageContext';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { isBackendMemoryId, mapBackendMemoryToLocal } from '../utils/memoryMapper';
import { languageLabelToCode } from '../utils/sarvamHelpers';

const HUB_TABS = [
  { id: 'all', label: 'All Stories' },
  { id: 'collections', label: 'Collections' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'saved', label: 'Favorites & Recent' },
  { id: 'intelligence', label: 'AI Intelligence' },
];

export function MemoryLibrary({
  memories = [],
  members = [],
  onToggleFavorite,
  onToggleBookmark,
  onRecordPlay,
  onDeleteMemory,
  onShowToast,
}) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState('all');
  const [savedFilter, setSavedFilter] = useState('favorites'); // 'favorites' | 'bookmarks' | 'recent'
  const [activeCollection, setActiveCollection] = useState('');

  const [search, setSearch] = useState('');
  const [selectedMember, setSelectedMember] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedCity, setSelectedCity] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedLanguage, setSelectedLanguage] = useState('All');
  const [selectedGeneration, setSelectedGeneration] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('grid');

  // Bulbul Narration Bar
  const [listeningId, setListeningId] = useState('');
  const [playingTitle, setPlayingTitle] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [listenError, setListenError] = useState('');

  // Backend memory sync state
  const [backendMemories, setBackendMemories] = useState([]);
  const [loadingBackend, setLoadingBackend] = useState(false);
  const [backendError, setBackendError] = useState('');
  const backendSignedIn = hasAccessToken();

  useEffect(() => {
    let active = true;
    if (!backendSignedIn) {
      setBackendMemories([]);
      setBackendError('');
      return () => {
        active = false;
      };
    }
    setLoadingBackend(true);
    setBackendError('');
    sarvamApi.listMemories().then((res) => {
      if (!active) return;
      setLoadingBackend(false);
      if (!res.ok || !Array.isArray(res.data)) {
        setBackendError(res.error || 'Could not load saved memories right now.');
        return;
      }
      setBackendMemories(res.data.map((m) => mapBackendMemoryToLocal(m)));
    });
    return () => {
      active = false;
    };
  }, [backendSignedIn]);

  const allMemories = useMemo(() => {
    const byId = new Map();
    memories.forEach((m) => byId.set(m.id, m));
    backendMemories.forEach((bm) => byId.set(bm.id, { ...(byId.get(bm.id) || {}), ...bm }));
    return Array.from(byId.values());
  }, [memories, backendMemories]);

  const handleDelete = async (memoryId) => {
    if (backendSignedIn && isBackendMemoryId(memoryId)) {
      const res = await sarvamApi.deleteMemory(memoryId);
      if (!res.ok) {
        setBackendError(res.error || 'Could not delete memory right now.');
        return;
      }
      setBackendMemories((prev) => prev.filter((m) => m.id !== memoryId));
    }
    onDeleteMemory?.(memoryId);
    onShowToast?.('Memory deleted');
  };

  const handleToggleFavorite = async (memoryId) => {
    const memory = allMemories.find((item) => item.id === memoryId);
    if (backendSignedIn && isBackendMemoryId(memoryId)) {
      const result = await sarvamApi.updateMemory(memoryId, {
        is_favorite: !memory?.isFavorite,
      });
      if (!result.ok || !result.data) {
        setBackendError(result.error || 'Could not update this favorite.');
        return;
      }
      setBackendMemories((current) =>
        current.map((item) =>
          item.id === memoryId
            ? { ...item, isFavorite: Boolean(result.data.is_favorite) }
            : item
        )
      );
      onToggleFavorite?.(memoryId);
      setBackendError('');
      return;
    }
    onToggleFavorite?.(memoryId);
  };

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleQuickListen = async (memory) => {
    const textSource = getMemoryFullText(memory);
    if (!textSource) {
      setListenError('This memory has no written story or transcript to narrate yet.');
      return;
    }

    setListenError('');
    setListeningId(memory.id);
    const res = await sarvamApi.speakText(
      textSource.slice(0, 2000),
      languageLabelToCode(memory.language)
    );
    setListeningId('');

    if (!res.ok || !res.data) {
      setListenError(res.error || 'Could not generate audio narration.');
      return;
    }

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(res.data));
    setPlayingTitle(memory.title);
    onRecordPlay?.(memory.id);
    onShowToast?.('Playing narration');
  };

  // Dynamic filter options derived from saved family memories
  const filterOptions = useMemo(() => {
    const memberSet = new Set([...members.map((m) => m.name), ...allMemories.map((m) => m.memberName)].filter(Boolean));
    const citySet = new Set(allMemories.map((m) => m.location).filter(Boolean));
    const yearSet = new Set(allMemories.map((m) => String(m.year || '')).filter(Boolean));
    const langSet = new Set(allMemories.map((m) => m.language).filter(Boolean));
    return {
      members: ['All', ...Array.from(memberSet)],
      cities: ['All', ...Array.from(citySet).sort()],
      years: ['All', ...Array.from(yearSet).sort((a, b) => Number(b) - Number(a))],
      languages: ['All', ...Array.from(langSet).sort()],
    };
  }, [allMemories, members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allMemories.filter((m) => {
      if (activeCollection && !matchesCollection(m, activeCollection, members)) return false;
      if (selectedMember !== 'All' && m.memberName !== selectedMember) return false;
      const catMatch =
        selectedCategory === 'All' ||
        m.category === selectedCategory ||
        (m.aiCategory || '').toLowerCase() === selectedCategory.toLowerCase();
      if (!catMatch) return false;
      if (selectedCity !== 'All' && m.location !== selectedCity) return false;
      if (selectedYear !== 'All' && String(m.year || '') !== selectedYear) return false;
      if (selectedLanguage !== 'All' && m.language !== selectedLanguage) return false;
      if (selectedGeneration !== 'All' && inferMemoryGeneration(m, members) !== selectedGeneration) {
        return false;
      }
      if (sortBy === 'favorites' && !m.isFavorite) return false;
      if (sortBy === 'recent' && !m.lastPlayedAt) return false;
      if (!q) return true;

      const haystack = [
        m.title,
        m.description,
        m.aiSummary,
        m.aiCategory,
        m.memberName,
        m.location,
        m.language,
        String(m.year || ''),
        ...(m.tags || []),
        getMemoryFullText(m),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return (Number(a.year) || 0) - (Number(b.year) || 0);
      if (sortBy === 'recent') {
        return String(b.lastPlayedAt || '').localeCompare(String(a.lastPlayedAt || ''));
      }
      return (Number(b.year) || 0) - (Number(a.year) || 0);
    });
  }, [
    allMemories,
    members,
    activeCollection,
    search,
    selectedMember,
    selectedCategory,
    selectedCity,
    selectedYear,
    selectedLanguage,
    selectedGeneration,
    sortBy,
  ]);

  const timelineGroups = useMemo(() => {
    const groups = new Map();
    const sorted = [...allMemories].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    for (const mem of sorted) {
      const label = mem.year ? String(mem.year) : 'Undated';
      const list = groups.get(label) || [];
      list.push(mem);
      groups.set(label, list);
    }
    return Array.from(groups.entries());
  }, [allMemories]);

  const savedLists = useMemo(
    () => ({
      favorites: allMemories.filter((m) => m.isFavorite),
      bookmarks: allMemories.filter((m) => m.isBookmarked),
      recent: [...allMemories]
        .filter((m) => m.lastPlayedAt)
        .sort((a, b) => String(b.lastPlayedAt || '').localeCompare(String(a.lastPlayedAt || ''))),
    }),
    [allMemories]
  );

  const recordingCount = useMemo(
    () => allMemories.filter((m) => m.hasAudio || m.originalAudioUrl || m.durationSec > 0).length,
    [allMemories]
  );

  const hasFilters = Boolean(
    search.trim() ||
      activeCollection ||
      selectedMember !== 'All' ||
      selectedCategory !== 'All' ||
      selectedCity !== 'All' ||
      selectedYear !== 'All' ||
      selectedLanguage !== 'All' ||
      selectedGeneration !== 'All' ||
      sortBy !== 'newest'
  );

  const resetFilters = () => {
    setSearch('');
    setActiveCollection('');
    setSelectedMember('All');
    setSelectedCategory('All');
    setSelectedCity('All');
    setSelectedYear('All');
    setSelectedLanguage('All');
    setSelectedGeneration('All');
    setSortBy('newest');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sienna">
            Family Memory Intelligence Hub
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium mt-1">
            {t('library.title')}
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5">
            {t('library.subtitle', { count: allMemories.length })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === 'all' && (
            <div className="inline-flex items-center p-1 rounded-xl bg-parchment border border-sand-border">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  viewMode === 'grid' ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {t('library.grid')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  viewMode === 'list' ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                {t('library.list')}
              </button>
            </div>
          )}
          <Button to="/record" variant="primary" size="md">
            <Mic className="w-4 h-4" />
            Record a Memory
          </Button>
        </div>
      </div>

      {/* Quiet 4-Stat Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Memories', value: allMemories.length },
          { label: 'Voice Recordings', value: recordingCount },
          {
            label: 'Favorites & Bookmarks',
            value: savedLists.favorites.length + savedLists.bookmarks.length,
          },
          { label: 'Languages Preserved', value: Math.max(0, filterOptions.languages.length - 1) },
        ].map((stat) => (
          <div key={stat.label} className="card-heirloom rounded-2xl px-4 py-3.5">
            <p className="text-[11px] font-medium text-taupe">{stat.label}</p>
            <p className="mt-1 font-serif text-2xl font-medium text-espresso tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Hub Navigation Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-sand-border pb-2">
        {HUB_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-chestnut text-warm-white'
                : 'text-umber hover:bg-parchment hover:text-espresso'
            }`}
          >
            {tab.id === 'intelligence' && <Sparkles className="w-3.5 h-3.5" />}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Inline Bulbul Narration Player */}
      {(audioUrl || listenError) && (
        <div className="card-heirloom rounded-2xl p-4 sm:p-5 space-y-2.5">
          {listenError ? (
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs text-[#9E3524]">{listenError}</p>
              <button
                type="button"
                onClick={() => setListenError('')}
                className="text-taupe hover:text-espresso cursor-pointer"
                aria-label="Dismiss audio message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-espresso flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-sienna" />
                  Listening: {playingTitle}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (audioUrl) URL.revokeObjectURL(audioUrl);
                    setAudioUrl('');
                    setPlayingTitle('');
                  }}
                  className="text-taupe hover:text-espresso cursor-pointer"
                  aria-label="Close narration player"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <audio src={audioUrl} controls autoPlay className="w-full h-10" />
            </>
          )}
        </div>
      )}

      {/* TAB: ALL STORIES */}
      {activeTab === 'all' && (
        <div className="space-y-5">
          <div className="card-heirloom rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="grid md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 text-taupe absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search titles, transcripts, stories, keywords, tags, or places…"
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label={t('library.clearFilters')}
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
                  {filterOptions.members.map((name) => (
                    <option key={name} value={name}>
                      {name === 'All' ? t('library.allMembers') : name}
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
                  <option value="newest">{t('library.sortNewest')}</option>
                  <option value="oldest">{t('library.sortOldest')}</option>
                  <option value="favorites">{t('library.sortFavorites')}</option>
                  <option value="recent">Recently played</option>
                </select>
              </div>
            </div>

            {/* Extra Metadata Filters */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <select
                aria-label="Filter by city"
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="px-3 py-2 rounded-xl bg-cream border border-sand-strong text-xs text-espresso focus:border-sienna outline-none"
              >
                {filterOptions.cities.map((city) => (
                  <option key={city} value={city}>
                    {city === 'All' ? 'All Cities' : city}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="px-3 py-2 rounded-xl bg-cream border border-sand-strong text-xs text-espresso focus:border-sienna outline-none"
              >
                {filterOptions.years.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr === 'All' ? 'All Years' : yr}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by language"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="px-3 py-2 rounded-xl bg-cream border border-sand-strong text-xs text-espresso focus:border-sienna outline-none"
              >
                {filterOptions.languages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang === 'All' ? 'All Languages' : lang}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by generation"
                value={selectedGeneration}
                onChange={(e) => setSelectedGeneration(e.target.value)}
                className="px-3 py-2 rounded-xl bg-cream border border-sand-strong text-xs text-espresso focus:border-sienna outline-none"
              >
                <option value="All">All Generations</option>
                {LIBRARY_GENERATIONS.map((gen) => (
                  <option key={gen} value={gen}>
                    {gen}
                  </option>
                ))}
              </select>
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
                  {cat === 'All' ? t('library.all') : cat}
                </button>
              ))}
              {activeCollection && (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-apricot text-sienna text-xs font-medium">
                  Collection: {MEMORY_COLLECTIONS.find((c) => c.id === activeCollection)?.label}
                  <button
                    type="button"
                    onClick={() => setActiveCollection('')}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-taupe">
            <span className="tabular-nums">
              {t('library.showing', { shown: filtered.length, total: allMemories.length })}
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-sienna font-medium hover:underline cursor-pointer"
              >
                {t('library.clearFilters')}
              </button>
            )}
          </div>

          {backendError && (
            <div className="rounded-xl border border-[#EBC6BF] bg-[#FBECE9] px-4 py-2.5 text-xs text-[#8F2F20]">
              {backendError}
            </div>
          )}

          {loadingBackend ? (
            <div className="card-heirloom rounded-2xl py-16 px-6 flex items-center justify-center gap-2 text-sm text-taupe">
              <Loader2 className="w-4 h-4 animate-spin text-lavender" />
              Loading saved family memories…
            </div>
          ) : allMemories.length === 0 ? (
            <div className="card-heirloom rounded-2xl py-16 px-6 text-center">
              <p className="font-serif text-2xl text-espresso">{t('library.emptyTitle')}</p>
              <p className="text-sm text-umber mt-2 max-w-md mx-auto">
                {t('library.emptyDesc')}
              </p>
              <div className="mt-6 flex justify-center">
                <Button to="/record" variant="primary" size="md">
                  {t('library.recordFirst')}
                </Button>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="card-heirloom rounded-2xl py-16 px-6 text-center">
              <p className="font-serif text-2xl text-espresso">{t('library.noneTitle')}</p>
              <p className="text-sm text-umber mt-2">{t('library.noneDesc')}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button variant="subtle" size="md" onClick={resetFilters}>
                  {t('library.showAll')}
                </Button>
                <Button to="/record" variant="primary" size="md">
                  {t('library.recordMemory')}
                </Button>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((memory) => (
                <MemoryCard
                  key={memory.id}
                  memory={memory}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleBookmark={onToggleBookmark}
                  onDeleteMemory={handleDelete}
                  onQuickListen={handleQuickListen}
                  isListening={listeningId === memory.id}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((memory) => (
                <MemoryCard
                  key={memory.id}
                  memory={memory}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleBookmark={onToggleBookmark}
                  onDeleteMemory={handleDelete}
                  onQuickListen={handleQuickListen}
                  isListening={listeningId === memory.id}
                  variant="list"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: COLLECTIONS */}
      {activeTab === 'collections' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {MEMORY_COLLECTIONS.map((col) => {
            const count = allMemories.filter((m) => matchesCollection(m, col.id, members)).length;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => {
                  setActiveCollection(col.id);
                  setActiveTab('all');
                }}
                className="card-heirloom card-heirloom-hover rounded-2xl p-6 text-left flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div>
                  <div className="w-10 h-10 rounded-xl bg-parchment text-sienna flex items-center justify-center mb-4">
                    <FolderHeart className="w-5 h-5" />
                  </div>
                  <h2 className="font-serif text-xl font-medium text-espresso">{col.label}</h2>
                  <p className="text-xs text-umber mt-1.5 leading-relaxed">{col.description}</p>
                </div>
                <p className="text-xs font-medium text-sienna tabular-nums">
                  {count} memor{count === 1 ? 'y' : 'ies'} →
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB: TIMELINE */}
      {activeTab === 'timeline' && (
        <div className="space-y-6">
          {timelineGroups.length === 0 ? (
            <div className="card-heirloom rounded-2xl py-16 px-6 text-center">
              <p className="font-serif text-2xl text-espresso">No chronological memories yet</p>
              <p className="text-sm text-umber mt-2">
                Add dates or years when saving stories to explore them chronologically.
              </p>
            </div>
          ) : (
            timelineGroups.map(([yearLabel, groupItems]) => (
              <section key={yearLabel} className="space-y-3">
                <h2 className="font-serif text-2xl text-espresso font-medium border-b border-sand-border pb-2 tabular-nums">
                  {yearLabel}
                </h2>
                <div className="space-y-3">
                  {groupItems.map((mem) => (
                    <div
                      key={mem.id}
                      className="card-heirloom rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <Link
                          to={`/memories/${mem.id}`}
                          className="font-serif text-lg text-espresso hover:text-sienna transition-colors"
                        >
                          {mem.title}
                        </Link>
                        <p className="text-xs text-taupe mt-1">
                          {mem.memberName} · {mem.location || 'Family Home'} · {mem.language}
                          {mem.durationSec > 0 ? ` · ${formatDuration(mem.durationSec)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleQuickListen(mem)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-chestnut hover:text-sienna cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Listen
                        </button>
                        <Link
                          to={`/memories/${mem.id}`}
                          className="text-xs font-medium text-sienna hover:underline"
                        >
                          Open →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* TAB: FAVORITES, BOOKMARKS & RECENTLY PLAYED */}
      {activeTab === 'saved' && (
        <div className="space-y-5">
          <div className="inline-flex p-1 rounded-xl bg-parchment border border-sand-border">
            {[
              { id: 'favorites', label: `Favorites (${savedLists.favorites.length})`, icon: Heart },
              { id: 'bookmarks', label: `Bookmarks (${savedLists.bookmarks.length})`, icon: Bookmark },
              { id: 'recent', label: `Recently Played (${savedLists.recent.length})`, icon: Clock },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSavedFilter(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    savedFilter === item.id ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {savedLists[savedFilter].length === 0 ? (
            <div className="card-heirloom rounded-2xl py-14 px-6 text-center">
              <p className="font-serif text-xl text-espresso">Nothing here yet</p>
              <p className="text-xs text-umber mt-1.5">
                {savedFilter === 'favorites'
                  ? 'Tap the heart on cherished memories to collect them here.'
                  : savedFilter === 'bookmarks'
                    ? 'Bookmark stories you want to revisit or share during your next family call.'
                    : 'Listen to any memory aloud or play its original recording to build your listening history.'}
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {savedLists[savedFilter].map((memory) => (
                <div key={memory.id} className="space-y-1.5">
                  {savedFilter === 'recent' && memory.lastPlayedAt && (
                    <p className="text-[11px] text-taupe">
                      Played {formatRelativeDate(memory.lastPlayedAt)}
                    </p>
                  )}
                  <MemoryCard
                    memory={memory}
                    onToggleFavorite={handleToggleFavorite}
                    onToggleBookmark={onToggleBookmark}
                    onDeleteMemory={handleDelete}
                    onQuickListen={handleQuickListen}
                    isListening={listeningId === memory.id}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: AI INTELLIGENCE */}
      {activeTab === 'intelligence' && (
        <FamilyIntelligencePanel memories={allMemories} members={members} />
      )}
    </div>
  );
}

export default MemoryLibrary;
