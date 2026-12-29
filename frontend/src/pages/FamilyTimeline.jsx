import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownUp,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button } from '../components/Button';
import { TimelineItem } from '../components/TimelineItem';
import { TimelineOverviewBar } from '../components/timeline/TimelineOverviewBar';
import { AddEditEventModal } from '../components/timeline/AddEditEventModal';
import { EventDetailsDrawer } from '../components/timeline/EventDetailsDrawer';
import { GenerationalHistoryPanel } from '../components/timeline/GenerationalHistoryPanel';
import {
  CATEGORY_STYLE,
  computeLocalTimelineOverview,
  deriveCityFromLocation,
  EVENT_CATEGORIES,
  formatEventDate,
  loadLocalEvents,
  mapApiEventToUi,
  saveLocalEvents,
} from '../components/timeline/timelineUtils';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { useLanguage } from '../i18n/LanguageContext';
import { SaveDeleteBar } from '../components/SaveDeleteBar';

const SAVED_EVENTS_KEY = 'yaadon_saved_events_v1';

function loadSavedEvents() {
  try {
    const raw = localStorage.getItem(SAVED_EVENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function FamilyTimeline({
  memories = [],
  photos = [],
  members = [],
  user = null,
  onToggleBookmark,
  onDeleteMemory,
  onShowToast,
}) {
  const { t } = useLanguage();
  const [savedEventIds, setSavedEventIds] = useState(loadSavedEvents);
  const toggleSavedEvent = (eventId) => {
    setSavedEventIds((prev) => {
      const exists = prev.includes(eventId);
      const next = exists ? prev.filter((id) => id !== eventId) : [...prev, eventId];
      try {
        localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      onShowToast?.(exists ? t('common.unsavedNotice') : t('common.savedNotice'));
      return next;
    });
  };
  const accountEmail = (user?.email || '').trim().toLowerCase();
  const [viewMode, setViewMode] = useState('chronological'); // chronological | generations
  const [order, setOrder] = useState('asc'); // asc = oldest first | desc = newest first
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [selectedEventId, setSelectedEventId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [editingEvent, setEditingEvent] = useState(null);

  // Backend vs Local Preview mode
  const [useBackend, setUseBackend] = useState(() => hasAccessToken());
  const [apiEvents, setApiEvents] = useState([]);
  const [apiOverview, setApiOverview] = useState(null);
  const [apiTotalPages, setApiTotalPages] = useState(1);
  const [apiTotal, setApiTotal] = useState(0);
  const [apiYears, setApiYears] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [localEvents, setLocalEvents] = useState(() => loadLocalEvents(accountEmail));

  useEffect(() => {
    setLocalEvents(loadLocalEvents(accountEmail));
  }, [accountEmail]);

  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState(null);
  const [extractError, setExtractError] = useState('');

  const persistLocal = (next) => {
    setLocalEvents(next);
    saveLocalEvents(next, accountEmail);
  };

  const fetchBackendEvents = useCallback(async () => {
    if (!hasAccessToken()) {
      setUseBackend(false);
      return;
    }
    setLoading(true);
    setError('');
    const [evRes, yearsRes] = await Promise.all([
      sarvamApi.listTimelineEvents({
        year: yearFilter || undefined,
        memberId: memberFilter || undefined,
        category: categoryFilter || undefined,
        city: cityFilter || undefined,
        search: search.trim() || undefined,
        order,
        page,
        pageSize,
      }),
      sarvamApi.listTimelineYears(),
    ]);
    setLoading(false);
    if (!evRes.ok || !evRes.data) {
      setError(evRes.error || 'Could not load timeline events right now.');
      return;
    }
    setUseBackend(true);
    setApiEvents((evRes.data.items || []).map(mapApiEventToUi));
    setApiTotal(evRes.data.total || 0);
    setApiTotalPages(evRes.data.total_pages || 1);
    if (evRes.data.overview) {
      setApiOverview({
        totalEvents: evRes.data.overview.total_events,
        totalMilestones: evRes.data.overview.total_milestones,
        yearsCovered: evRes.data.overview.years_covered,
        earliestYear: evRes.data.overview.earliest_year,
        latestYear: evRes.data.overview.latest_year,
        recentEventsCount: evRes.data.overview.recent_events_count,
      });
    }
    if (yearsRes.ok && Array.isArray(yearsRes.data)) {
      setApiYears(yearsRes.data.map((y) => y.year));
    }
  }, [yearFilter, memberFilter, categoryFilter, cityFilter, search, order, page]);

  useEffect(() => {
    if (hasAccessToken()) {
      fetchBackendEvents();
    }
  }, [fetchBackendEvents]);

  // Local filtered events when not connected to backend session
  const filteredLocalEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = localEvents.filter((ev) => {
      if (yearFilter && String(ev.year) !== String(yearFilter)) return false;
      if (categoryFilter && ev.category !== categoryFilter) return false;
      if (cityFilter && !(ev.city || ev.location || '').toLowerCase().includes(cityFilter.toLowerCase())) {
        return false;
      }
      if (memberFilter && !(ev.familyMembers || []).some((m) => m.id === memberFilter)) {
        return false;
      }
      if (
        q &&
        !`${ev.title} ${ev.description} ${ev.location} ${ev.city} ${ev.category}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return list.sort((a, b) =>
      order === 'asc'
        ? (a.eventDate || '').localeCompare(b.eventDate || '')
        : (b.eventDate || '').localeCompare(a.eventDate || '')
    );
  }, [localEvents, yearFilter, categoryFilter, cityFilter, memberFilter, search, order]);

  const activeEvents = useBackend ? apiEvents : filteredLocalEvents;
  const overview = useMemo(
    () => (useBackend && apiOverview ? apiOverview : computeLocalTimelineOverview(localEvents)),
    [useBackend, apiOverview, localEvents]
  );

  const availableYears = useMemo(() => {
    if (useBackend && apiYears.length) return apiYears;
    return Array.from(
      new Set(localEvents.map((e) => e.year).filter((y) => Number.isFinite(y)))
    ).sort((a, b) => a - b);
  }, [useBackend, apiYears, localEvents]);

  const availableCities = useMemo(() => {
    const source = useBackend ? apiEvents : localEvents;
    return Array.from(
      new Set(source.map((e) => e.city || deriveCityFromLocation(e.location)).filter(Boolean))
    ).sort();
  }, [useBackend, apiEvents, localEvents]);

  const selectedEvent = useMemo(
    () => activeEvents.find((e) => e.id === selectedEventId) || null,
    [activeEvents, selectedEventId]
  );

  const openAddModal = () => {
    setModalMode('add');
    setEditingEvent(null);
    setModalOpen(true);
  };

  const openEditModal = (ev) => {
    setModalMode('edit');
    setEditingEvent(ev);
    setModalOpen(true);
  };

  const handleSaveEvent = async ({ mode, eventId, payload, photoFiles, photoPreviews }) => {
    if (useBackend && hasAccessToken()) {
      const res =
        mode === 'edit' && eventId
          ? await sarvamApi.updateTimelineEvent(eventId, payload)
          : await sarvamApi.createTimelineEvent(payload);
      if (!res.ok || !res.data) {
        throw new Error(res.error || 'Could not save timeline event.');
      }
      if (photoFiles && photoFiles.length > 0) {
        const phRes = await sarvamApi.uploadEventPhotos(res.data.id, photoFiles, payload.title);
        if (!phRes.ok) {
          onShowToast?.('Event saved, but photograph upload failed.');
        }
      }
      await fetchBackendEvents();
      setSelectedEventId(res.data.id);
      onShowToast?.(mode === 'edit' ? 'Timeline event updated' : 'Added to family timeline');
      return;
    }

    // Local preview fallback
    const mappedMembers = (payload.family_member_ids || [])
      .map((id) => members.find((m) => m.id === id))
      .filter(Boolean)
      .map((m) => ({
        id: m.id,
        name: m.name,
        relation: m.relation || '',
        generation: m.generation || '',
        photoUrl: m.avatarUrl || '',
      }));

    const mappedMemories = (payload.memory_ids || [])
      .map((id) => memories.find((m) => m.id === id))
      .filter(Boolean)
      .map((m) => ({
        id: m.id,
        title: m.title,
        memoryDate: m.date || '',
        memberName: m.memberName || '',
        summary: m.description || '',
      }));

    const newPhotos = (photoPreviews || []).map((pv, i) => ({
      id: `local-ph-${Date.now()}-${i}`,
      mediaUrl: pv.url,
      caption: pv.name,
    }));

    const year = payload.event_date ? parseInt(payload.event_date.slice(0, 4), 10) : null;

    if (mode === 'edit' && eventId) {
      const next = localEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              title: payload.title,
              category: payload.category,
              eventDate: payload.event_date,
              year,
              location: payload.location || '',
              city: payload.city || deriveCityFromLocation(payload.location),
              generation: payload.generation || '',
              description: payload.description || '',
              isMilestone: Boolean(payload.is_milestone),
              source: payload.source || ev.source,
              familyMembers: mappedMembers,
              memories: mappedMemories,
              photos: [...(ev.photos || []), ...newPhotos],
              updatedAt: new Date().toISOString(),
            }
          : ev
      );
      persistLocal(next);
      onShowToast?.('Timeline event updated');
      return;
    }

    const created = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: payload.title,
      category: payload.category,
      eventDate: payload.event_date,
      year,
      location: payload.location || '',
      city: payload.city || deriveCityFromLocation(payload.location),
      generation: payload.generation || '',
      description: payload.description || '',
      isMilestone: Boolean(payload.is_milestone),
      source: payload.source || 'manual',
      familyMembers: mappedMembers,
      memories: mappedMemories,
      photos: newPhotos,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    persistLocal([created, ...localEvents]);
    setSelectedEventId(created.id);
    onShowToast?.('Added to family timeline');
  };

  const handleDeleteEvent = async (eventId) => {
    if (useBackend && hasAccessToken()) {
      const res = await sarvamApi.deleteTimelineEvent(eventId);
      if (!res.ok) {
        onShowToast?.(res.error || 'Could not delete event.');
        return;
      }
      await fetchBackendEvents();
      onShowToast?.('Timeline event deleted');
      return;
    }
    persistLocal(localEvents.filter((ev) => ev.id !== eventId));
    onShowToast?.('Timeline event deleted');
  };

  const handleUploadEventPhotos = async (eventId, files) => {
    if (useBackend && hasAccessToken()) {
      const res = await sarvamApi.uploadEventPhotos(eventId, files);
      if (!res.ok) {
        onShowToast?.(res.error || 'Could not upload photographs.');
        return;
      }
      await fetchBackendEvents();
      onShowToast?.('Photographs added to event');
      return;
    }
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        setLocalEvents((prev) => {
          const next = prev.map((ev) =>
            ev.id === eventId
              ? {
                  ...ev,
                  photos: [
                    ...(ev.photos || []),
                    { id: `local-ph-${Date.now()}`, mediaUrl: reader.result, caption: file.name },
                  ],
                }
              : ev
          );
          saveLocalEvents(next, accountEmail);
          return next;
        });
      };
      reader.readAsDataURL(file);
    });
    onShowToast?.('Photographs added to event');
  };

  const handleConnectMemory = async (eventId, memoryId) => {
    if (useBackend && hasAccessToken()) {
      const res = await sarvamApi.connectEventMemory(eventId, memoryId);
      if (!res.ok) {
        onShowToast?.(res.error || 'Could not link memory.');
        return;
      }
      await fetchBackendEvents();
      onShowToast?.('Memory linked to event');
      return;
    }
    const mem = memories.find((m) => m.id === memoryId);
    if (!mem) return;
    persistLocal(
      localEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              memories: [
                ...(ev.memories || []),
                {
                  id: mem.id,
                  title: mem.title,
                  memoryDate: mem.date || '',
                  memberName: mem.memberName || '',
                },
              ],
            }
          : ev
      )
    );
    onShowToast?.('Memory linked to event');
  };

  const handleEventUpdated = (updatedEvent) => {
    if (useBackend) {
      setApiEvents((prev) => prev.map((ev) => (ev.id === updatedEvent.id ? updatedEvent : ev)));
    } else {
      persistLocal(localEvents.map((ev) => (ev.id === updatedEvent.id ? updatedEvent : ev)));
    }
  };

  const handleExtractFromMemories = async () => {
    if (memories.length === 0) {
      setExtractError('Save at least one memory first to find events.');
      return;
    }
    setExtractError('');
    setExtracting(true);
    const payload = memories.slice(0, 20).map((m) => ({
      title: m.title || '',
      date: m.date || String(m.year || ''),
      member_name: m.memberName || '',
      location: m.location || '',
      text: [
        ...(m.story || []),
        ...(m.transcript || []).map((t) => (typeof t === 'string' ? t : t.text)),
        m.description || '',
      ]
        .filter(Boolean)
        .join(' ')
        .slice(0, 1200),
    }));
    const res = await sarvamApi.extractTimelineEntities(payload);
    setExtracting(false);
    if (!res.ok || !res.data) {
      setExtractError(res.error || 'Could not find events right now.');
      return;
    }
    setExtracted(res.data);
    onShowToast?.('Found people, places, and dates from your memories');
  };

  const clearFilters = () => {
    setSearch('');
    setYearFilter('');
    setMemberFilter('');
    setCategoryFilter('');
    setCityFilter('');
    setPage(1);
  };

  const sortedMemories = useMemo(
    () =>
      [...memories].sort((a, b) =>
        order === 'asc' ? (a.year || 0) - (b.year || 0) : (b.year || 0) - (a.year || 0)
      ),
    [memories, order]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-plum-ink font-medium">
            {t('timeline.title')}
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5 max-w-2xl">
            {t('timeline.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-beige border border-beige-border">
            <button
              type="button"
              onClick={() => setViewMode('chronological')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'chronological'
                  ? 'bg-warm-white text-plum-ink shadow-xs'
                  : 'text-taupe hover:text-plum-ink'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              By Date
            </button>
            <button
              type="button"
              onClick={() => setViewMode('generations')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'generations'
                  ? 'bg-warm-white text-plum-ink shadow-xs'
                  : 'text-taupe hover:text-plum-ink'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              By Generation
            </button>
          </div>

          <Button
            variant="primary"
            size="md"
            onClick={openAddModal}
            className="!bg-lavender hover:!bg-lavender-hover"
          >
            <Plus className="w-4 h-4" />
            Add Event
          </Button>
        </div>
      </div>

      {/* Overview KPIs */}
      <TimelineOverviewBar overview={overview} />

      {/* Search & Filters Bar */}
      <div className="rounded-2xl bg-warm-white border border-beige-border p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-taupe absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search events by title, description, place, or category…"
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-ivory border border-beige-border text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
              setPage(1);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-beige border border-beige-border text-xs font-medium text-plum-ink hover:bg-lavender-soft transition-colors cursor-pointer shrink-0"
          >
            <ArrowDownUp className="w-3.5 h-3.5 text-lavender" />
            {order === 'asc' ? 'Oldest First' : 'Newest First'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by year"
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 rounded-lg bg-ivory border border-beige-border text-xs text-plum-ink outline-none"
          >
            <option value="">All Years</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 rounded-lg bg-ivory border border-beige-border text-xs text-plum-ink outline-none"
          >
            <option value="">All Categories</option>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by family member"
            value={memberFilter}
            onChange={(e) => {
              setMemberFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 rounded-lg bg-ivory border border-beige-border text-xs text-plum-ink outline-none"
          >
            <option value="">All Family Members</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by city"
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 rounded-lg bg-ivory border border-beige-border text-xs text-plum-ink outline-none"
          >
            <option value="">All Cities</option>
            {availableCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {(search || yearFilter || categoryFilter || memberFilter || cityFilter) && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-lavender hover:underline cursor-pointer px-2"
            >
              Clear filters
            </button>
          )}

          {memories.length > 0 && (
            <button
              type="button"
              onClick={handleExtractFromMemories}
              disabled={extracting}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-lavender-soft border border-lavender-border text-xs font-medium text-lavender hover:border-lavender cursor-pointer"
            >
              {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Find Events in Memories
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-[#FBECE9] border border-[#EBC6BF] px-4 py-3 text-xs text-[#6B2B1E] flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchBackendEvents}
            className="font-medium underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {extractError && (
        <p className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-4 py-2.5">
          {extractError}
        </p>
      )}

      {extracted && (
        <section className="rounded-2xl bg-warm-white border border-beige-border p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg text-plum-ink font-medium flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-lavender" />
              People, Places &amp; Dates from Your Memories
            </h2>
            <button
              type="button"
              onClick={() => setExtracted(null)}
              className="text-xs text-taupe hover:text-plum-ink cursor-pointer"
            >
              Hide
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-ivory border border-beige-border p-3">
              <p className="text-taupe flex items-center gap-1 mb-1">
                <Users className="w-3.5 h-3.5 text-lavender" /> People
              </p>
              <p className="text-plum-ink">{(extracted.people || []).join(', ') || 'None noted'}</p>
            </div>
            <div className="rounded-xl bg-ivory border border-beige-border p-3">
              <p className="text-taupe flex items-center gap-1 mb-1">
                <MapPin className="w-3.5 h-3.5 text-lavender" /> Places
              </p>
              <p className="text-plum-ink">{(extracted.places || []).join(', ') || 'None noted'}</p>
            </div>
            <div className="rounded-xl bg-ivory border border-beige-border p-3">
              <p className="text-taupe mb-1">Dates Mentioned</p>
              <p className="text-plum-ink tabular-nums">
                {(extracted.dates || []).join(', ') || 'None noted'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Main Content View */}
      {loading && activeEvents.length === 0 ? (
        <div className="rounded-3xl bg-warm-white border border-beige-border py-16 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-lavender mx-auto" />
          <p className="text-sm text-taupe">Loading family timeline…</p>
        </div>
      ) : viewMode === 'generations' ? (
        <GenerationalHistoryPanel events={activeEvents} onSelectEvent={setSelectedEventId} />
      ) : activeEvents.length === 0 ? (
        <div className="rounded-3xl bg-warm-white border border-beige-border py-14 px-6 text-center space-y-4">
          <h2 className="font-serif text-2xl text-plum-ink font-medium">
            No timeline events yet
          </h2>
          <p className="text-sm text-umber max-w-md mx-auto">
            Add birthdays, weddings, trips, and festivals to see your family story in order.
          </p>
          <div className="flex justify-center">
            <Button
              variant="primary"
              size="md"
              onClick={openAddModal}
              className="!bg-lavender hover:!bg-lavender-hover"
            >
              <Plus className="w-4 h-4" />
              Add First Event
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Chronological vertical connecting line timeline */}
          <div className="relative pl-6 sm:pl-9 border-l-2 border-lavender-border space-y-6">
            {activeEvents.map((ev) => {
              const isSelected = selectedEventId === ev.id;
              const coverPhoto = (ev.photos || []).find((p) => p.mediaUrl)?.mediaUrl || '';
              return (
                <article key={ev.id} className="relative">
                  {/* Connector Dot */}
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[31px] sm:-left-[43px] top-6 h-3.5 w-3.5 rounded-full border-2 ${
                      isSelected
                        ? 'bg-lavender border-warm-white ring-2 ring-lavender/40'
                        : 'bg-warm-white border-lavender'
                    }`}
                  />

                  <button
                    type="button"
                    onClick={() => setSelectedEventId(isSelected ? '' : ev.id)}
                    className={`w-full text-left rounded-2xl bg-warm-white border p-4 sm:p-5 transition-all cursor-pointer shadow-[0_3px_14px_-8px_rgba(43,31,22,0.12)] flex flex-col sm:flex-row gap-4 ${
                      isSelected
                        ? 'border-lavender ring-2 ring-lavender/40'
                        : 'border-beige-border hover:border-lavender-border'
                    }`}
                  >
                    {coverPhoto && (
                      <div className="w-full sm:w-32 h-36 sm:h-28 rounded-xl overflow-hidden border border-beige-border bg-beige shrink-0">
                        <img
                          src={coverPhoto}
                          alt={ev.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-lavender tabular-nums">
                          {formatEventDate(ev.eventDate)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                            CATEGORY_STYLE[ev.category] || CATEGORY_STYLE.Other
                          }`}
                        >
                          {ev.category}
                        </span>
                        {ev.generation && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] bg-beige text-umber border border-beige-border">
                            {ev.generation}
                          </span>
                        )}
                      </div>

                      <h3 className="font-serif text-xl text-plum-ink font-medium truncate">
                        {ev.title}
                      </h3>

                      {(ev.description || ev.aiSummary) && (
                        <p className="text-xs sm:text-sm text-umber leading-relaxed line-clamp-2">
                          {ev.description || ev.aiSummary}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-taupe pt-1">
                        {(ev.location || ev.city) && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {ev.location || ev.city}
                          </span>
                        )}
                        {(ev.familyMembers || []).length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {ev.familyMembers.map((m) => m.name).join(', ')}
                          </span>
                        )}
                        {(ev.memories || []).length > 0 && (
                          <span className="tabular-nums">
                            {ev.memories.length} linked {ev.memories.length === 1 ? 'memory' : 'memories'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  <div className="mt-2 px-1">
                    <SaveDeleteBar
                      compact
                      saved={savedEventIds.includes(ev.id)}
                      onSave={() => toggleSavedEvent(ev.id)}
                      onDelete={() => handleDeleteEvent(ev.id)}
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination (Backend Mode) */}
          {useBackend && apiTotalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-taupe">
              <span className="tabular-nums">
                Page {page} of {apiTotalPages} ({apiTotal} events)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= apiTotalPages}
                  onClick={() => setPage((p) => Math.min(apiTotalPages, p + 1))}
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Selected Event Details Drawer */}
      {selectedEvent && (
        <EventDetailsDrawer
          event={selectedEvent}
          memories={memories}
          onClose={() => setSelectedEventId('')}
          onEdit={openEditModal}
          onDelete={handleDeleteEvent}
          onUploadPhotos={handleUploadEventPhotos}
          onConnectMemory={handleConnectMemory}
          onEventUpdated={handleEventUpdated}
          onShowToast={onShowToast}
        />
      )}

      {/* Connected Recorded Memories Chronology (Preserves existing experience) */}
      {sortedMemories.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-beige-border">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl text-plum-ink font-medium">
                Saved Family Memories ({sortedMemories.length})
              </h2>
              <p className="text-xs text-taupe mt-0.5">
                Your recorded stories shown in order with your family events.
              </p>
            </div>
            <Link to="/record" className="text-xs font-medium text-lavender hover:underline">
              + Record Memory
            </Link>
          </div>
          <div className="relative pl-6 sm:pl-8 border-l border-beige-border space-y-5">
            {sortedMemories.slice(0, 8).map((memory) => {
              const linkedPhotos = photos.filter((p) => p.linkedMemoryId === memory.id);
              return (
                <div key={memory.id} className="space-y-2">
                  <TimelineItem
                    memory={memory}
                    saved={Boolean(memory.isBookmarked)}
                    onSave={onToggleBookmark ? () => onToggleBookmark(memory.id) : undefined}
                    onDelete={onDeleteMemory ? () => onDeleteMemory(memory.id) : undefined}
                  />
                  {linkedPhotos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pl-2">
                      {linkedPhotos.map((ph) => (
                        <Link
                          key={ph.id}
                          to="/gallery"
                          className="flex items-center gap-2 rounded-xl bg-beige/70 border border-beige-border p-1.5"
                        >
                          <img
                            src={ph.imageUrl}
                            alt={ph.title}
                            className="h-9 w-9 rounded-lg object-cover"
                          />
                          <span className="text-xs text-plum-ink pr-1">{ph.title}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Add / Edit Timeline Event Modal */}
      <AddEditEventModal
        open={modalOpen}
        mode={modalMode}
        initialEvent={editingEvent}
        members={members}
        memories={memories}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveEvent}
      />
    </div>
  );
}

export default FamilyTimeline;
