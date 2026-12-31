import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarPlus,
  Compass,
  ImagePlus,
  Images,
  Layers,
  Loader2,
  Mic,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { StatCard } from '../components/dashboard/StatCard';
import { RecentMemoriesSection } from '../components/dashboard/RecentMemoriesSection';
import { RecentPhotosSection } from '../components/dashboard/RecentPhotosSection';
import { UpcomingEventsCard } from '../components/dashboard/UpcomingEventsCard';
import { RecentActivityCard } from '../components/dashboard/RecentActivityCard';
import { dashboardService } from '../services/dashboardService';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { isBackendMemoryId } from '../utils/memoryMapper';
import { useLanguage } from '../i18n/LanguageContext';

function getGreetingKey() {
  const hour = new Date().getHours();
  if (hour < 12) return 'dashboard.greetingMorning';
  if (hour < 17) return 'dashboard.greetingAfternoon';
  return 'dashboard.greetingEvening';
}

function getFormattedToday() {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Y';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function safeImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}

function buildLocalUpcomingEvents(reminders = [], members = []) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const events = [];

  for (const r of reminders) {
    if (r.isCompleted || !r.reminderDate) continue;
    const parts = String(r.reminderDate).split('-').map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(Number.isNaN)) continue;
    let target = new Date(
      r.recurringYearly ? today.getFullYear() : parts[0],
      parts[1] - 1,
      parts[2]
    );
    if (r.recurringYearly && target < today) {
      target = new Date(today.getFullYear() + 1, parts[1] - 1, parts[2]);
    }
    const daysAway = Math.round((target - today) / (1000 * 60 * 60 * 24));
    if (daysAway >= 0) {
      events.push({
        id: `rem-${r.id}`,
        title: r.title,
        type: String(r.type || 'Celebration'),
        relation: r.notes || r.reminderDate,
        dateLabel: daysAway === 0 ? 'Today' : daysAway === 1 ? 'Tomorrow' : `In ${daysAway} days`,
        daysAway,
        targetRoute: '/connect',
      });
    }
  }

  for (const m of members) {
    if (!m.birthDate) continue;
    const parts = String(m.birthDate).split('-').map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(Number.isNaN)) continue;
    let target = new Date(today.getFullYear(), parts[1] - 1, parts[2]);
    if (target < today) target = new Date(today.getFullYear() + 1, parts[1] - 1, parts[2]);
    const daysAway = Math.round((target - today) / (1000 * 60 * 60 * 24));
    events.push({
      id: `bday-${m.id}`,
      title: `${m.name}'s Birthday`,
      type: 'Birthday',
      relation: m.relation || 'Family Member',
      dateLabel: daysAway === 0 ? 'Today' : daysAway === 1 ? 'Tomorrow' : `In ${daysAway} days`,
      daysAway,
      targetRoute: '/members',
    });
  }

  return events.sort((a, b) => a.daysAway - b.daysAway).slice(0, 6);
}

function countLocalGenerations(members = []) {
  const unique = new Set(
    members
      .map((m) => String(m.generation || '').trim().toLowerCase())
      .filter(Boolean)
  );
  return unique.size;
}

function mapApiMemory(item) {
  return {
    id: item.id,
    title: item.title,
    description: item.description || '',
    aiSummary: item.ai_summary || '',
    category: item.category || '',
    location: item.location || '',
    memberName: item.member_name || 'Family member',
    date: item.memory_date || '',
    year: item.year || '',
    imageUrl: safeImageUrl(item.image_url),
    hasAudio: Boolean(item.has_audio),
    isFavorite: Boolean(item.is_favorite),
  };
}

function mapApiPhoto(item) {
  return {
    id: item.id,
    sourceTable: item.source_table || 'family_photos',
    title: item.title,
    imageUrl: safeImageUrl(item.image_url),
    restoredImageUrl: safeImageUrl(item.restored_image_url),
    year: item.year || '',
    photoDate: item.event_date || '',
    uploadDate: item.created_at ? String(item.created_at).slice(0, 10) : '',
    memberName: item.member_name || (Array.isArray(item.people_names) ? item.people_names[0] || '' : ''),
    isFavorite: Boolean(item.is_favorite),
  };
}

function mapApiUpcomingEvent(item) {
  return {
    id: item.id,
    title: item.title,
    type: item.type || 'Celebration',
    relation: item.relation || '',
    dateLabel: item.date_label || '',
    daysAway: item.days_away ?? 0,
    targetRoute: typeof item.target_route === 'string' && item.target_route.startsWith('/')
      ? item.target_route
      : '/timeline',
  };
}

function mapApiActivity(item) {
  return {
    id: item.id,
    actor: item.actor || 'Family',
    action: item.action || '',
    type: item.type || 'memory',
    timeAgo: item.time_ago || 'Recently',
    targetRoute: typeof item.target_route === 'string' && item.target_route.startsWith('/')
      ? item.target_route
      : '/dashboard',
  };
}

export function Dashboard({
  user,
  activeSpace,
  memories = [],
  members = [],
  photos = [],
  reminders = [],
  onToggleBookmark,
  onDeleteMemory,
  onTogglePhotoFavorite,
  onDeletePhoto,
  onShowToast,
}) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [backendConnected, setBackendConnected] = useState(() => dashboardService.isConnected());
  const [loading, setLoading] = useState(() => dashboardService.isConnected());
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [apiSummary, setApiSummary] = useState(null);
  const [apiMemories, setApiMemories] = useState(null);
  const [apiPhotos, setApiPhotos] = useState(null);
  const [apiEvents, setApiEvents] = useState(null);
  const [apiActivities, setApiActivities] = useState(null);

  // On-demand Sarvam 105B highlights state (never fetched on mount)
  const [highlightsLoading, setHighlightsLoading] = useState(false);
  const [highlightsError, setHighlightsError] = useState('');
  const [highlightsResult, setHighlightsResult] = useState(null);

  // On-demand Sarvam Prism request router state (never fetched on mount)
  const [routeQuery, setRouteQuery] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [routeResult, setRouteResult] = useState(null);

  const displayName = (user?.name || 'Family Member').trim();
  const firstName = displayName.split(/\s+/)[0] || 'Friend';
  const spaceName = apiSummary?.family_name || activeSpace?.name || 'Your Family Space';
  const todayLabel = useMemo(() => getFormattedToday(), []);
  const profileAvatar = safeImageUrl(user?.avatarUrl || user?.photoUrl);

  const fetchDashboard = useCallback(async ({ isManualRefresh = false, signal } = {}) => {
    const connected = dashboardService.isConnected();
    setBackendConnected(connected);

    if (!connected) {
      setLoading(false);
      setRefreshing(false);
      setLoadError('');
      setApiSummary(null);
      setApiMemories(null);
      setApiPhotos(null);
      setApiEvents(null);
      setApiActivities(null);
      return;
    }

    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError('');

    const [summaryRes, memoriesRes, photosRes, eventsRes, activitiesRes] = await Promise.all([
      dashboardService.getSummary({ signal }),
      dashboardService.getRecentMemories({ limit: 6, offset: 0, signal }),
      dashboardService.getRecentPhotos({ limit: 8, offset: 0, signal }),
      dashboardService.getUpcomingEvents({ limit: 6, signal }),
      dashboardService.getRecentActivities({ limit: 8, offset: 0, signal }),
    ]);

    if (
      summaryRes.aborted ||
      memoriesRes.aborted ||
      photosRes.aborted ||
      eventsRes.aborted ||
      activitiesRes.aborted
    ) {
      return;
    }

    const errors = [];
    if (summaryRes.ok && summaryRes.data) setApiSummary(summaryRes.data);
    else if (summaryRes.error) errors.push(summaryRes.error);

    if (memoriesRes.ok && Array.isArray(memoriesRes.data?.items)) {
      setApiMemories(memoriesRes.data.items.map(mapApiMemory));
    } else if (memoriesRes.error) errors.push(memoriesRes.error);

    if (photosRes.ok && Array.isArray(photosRes.data?.items)) {
      setApiPhotos(photosRes.data.items.map(mapApiPhoto));
    } else if (photosRes.error) errors.push(photosRes.error);

    if (eventsRes.ok && Array.isArray(eventsRes.data)) {
      setApiEvents(eventsRes.data.map(mapApiUpcomingEvent));
    } else if (eventsRes.error) errors.push(eventsRes.error);

    if (activitiesRes.ok && Array.isArray(activitiesRes.data?.items)) {
      setApiActivities(activitiesRes.data.items.map(mapApiActivity));
    } else if (activitiesRes.error) errors.push(activitiesRes.error);

    if (errors.length > 0) {
      setLoadError(errors[0]);
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  const handleDeleteMemory = async (memoryId) => {
    if (hasAccessToken() && isBackendMemoryId(memoryId)) {
      const result = await sarvamApi.deleteMemory(memoryId);
      if (!result.ok) {
        setLoadError(result.error || 'Could not delete this memory.');
        return;
      }
      setApiMemories((current) =>
        Array.isArray(current) ? current.filter((item) => item.id !== memoryId) : current
      );
    }
    onDeleteMemory?.(memoryId);
  };

  const handleTogglePhotoFavorite = async (photoId) => {
    const photo = resolvedPhotos.find((item) => item.id === photoId);
    if (hasAccessToken() && isBackendMemoryId(photoId)) {
      const nextFavorite = !photo?.isFavorite;
      const result =
        photo?.sourceTable === 'gallery_items'
          ? await sarvamApi.updateGalleryItem(photoId, { is_favorite: nextFavorite })
          : await sarvamApi.togglePhotoFavorite(photoId, nextFavorite);
      if (!result.ok) {
        setLoadError(result.error || 'Could not update this photograph.');
        return;
      }
      setApiPhotos((current) =>
        Array.isArray(current)
          ? current.map((item) =>
              item.id === photoId
                ? { ...item, isFavorite: Boolean(result.data?.is_favorite ?? nextFavorite) }
                : item
            )
          : current
      );
    }
    onTogglePhotoFavorite?.(photoId);
    onShowToast?.(
      photo?.isFavorite ? t('common.unsavedNotice') : t('common.savedNotice')
    );
  };

  const handleDeletePhoto = async (photoId) => {
    if (hasAccessToken() && isBackendMemoryId(photoId)) {
      const photo = resolvedPhotos.find((item) => item.id === photoId);
      const result =
        photo?.sourceTable === 'gallery_items'
          ? await sarvamApi.deleteGalleryItem(photoId)
          : await sarvamApi.deletePhoto(photoId);
      if (!result.ok) {
        setLoadError(result.error || 'Could not delete this photograph.');
        return;
      }
      setApiPhotos((current) =>
        Array.isArray(current) ? current.filter((item) => item.id !== photoId) : current
      );
    }
    onDeletePhoto?.(photoId);
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboard({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchDashboard]);

  // Resolved data strictly from real backend response (when signed in) or real local workspace records (no hardcoded preview data)
  const resolvedMemories = useMemo(
    () => (apiMemories !== null ? apiMemories : memories),
    [apiMemories, memories]
  );

  const resolvedPhotos = useMemo(
    () => (apiPhotos !== null ? apiPhotos : photos),
    [apiPhotos, photos]
  );

  const resolvedEvents = useMemo(
    () => (apiEvents !== null ? apiEvents : buildLocalUpcomingEvents(reminders, members)),
    [apiEvents, reminders, members]
  );

  const resolvedActivities = useMemo(() => {
    if (apiActivities !== null) return apiActivities;
    const local = [];
    if (memories[0]) {
      local.push({
        id: `act-mem-${memories[0].id}`,
        actor: memories[0].memberName || firstName,
        action: `recorded the memory "${memories[0].title}"`,
        timeAgo: memories[0].date || 'Recently',
        type: 'memory',
        targetRoute: `/memories/${encodeURIComponent(memories[0].id)}`,
      });
    }
    if (photos[0]) {
      local.push({
        id: `act-ph-${photos[0].id}`,
        actor: photos[0].memberName || firstName,
        action: `uploaded "${photos[0].title}" to the photo gallery`,
        timeAgo: photos[0].uploadDate || photos[0].photoDate || photos[0].year || 'Recently',
        type: 'photo',
        targetRoute: '/gallery',
      });
    }
    if (members[0]) {
      local.push({
        id: `act-m-${members[0].id}`,
        actor: members[0].name,
        action: `joined the Family Tree${members[0].relation ? ` (${members[0].relation})` : ''}`,
        timeAgo: members[0].joinedDate || 'Recently',
        type: 'member',
        targetRoute: '/members',
      });
    }
    if (reminders[0]) {
      local.push({
        id: `act-rem-${reminders[0].id}`,
        actor: firstName,
        action: `added the family event "${reminders[0].title}"`,
        timeAgo: reminders[0].reminderDate || 'Recently',
        type: 'event',
        targetRoute: '/timeline',
      });
    }
    return local;
  }, [apiActivities, memories, photos, members, reminders, firstName]);

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source = resolvedMemories.slice(0, 6);
    if (!q) return source.slice(0, 3);
    return source
      .filter((m) =>
        [m.title, m.memberName, m.location, m.category, m.description, String(m.year || '')]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 3);
  }, [resolvedMemories, searchQuery]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return resolvedPhotos.slice(0, 4);
    return resolvedPhotos
      .filter((p) =>
        [p.title, p.memberName, String(p.year || ''), p.uploadDate || p.photoDate]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 4);
  }, [resolvedPhotos, searchQuery]);

  const stats = [
    {
      label: t('dashboard.statTotalMembers'),
      value: apiSummary ? apiSummary.total_family_members : members.length,
      subtitle: t('dashboard.statMembersSub'),
      icon: Users,
      to: '/members',
    },
    {
      label: t('dashboard.statTotalMemories'),
      value: apiSummary ? apiSummary.total_memories : memories.length,
      subtitle: t('dashboard.statMemoriesSub'),
      icon: BookOpen,
      to: '/library',
    },
    {
      label: t('dashboard.statTotalPhotos'),
      value: apiSummary ? apiSummary.total_photos : photos.length,
      subtitle: t('dashboard.statPhotosSub'),
      icon: Images,
      to: '/gallery',
    },
    {
      label: t('dashboard.statTotalGenerations'),
      value: apiSummary ? apiSummary.total_generations : countLocalGenerations(members),
      subtitle: t('dashboard.statGenerationsSub'),
      icon: Layers,
      to: '/members',
    },
  ];

  const handleGenerateHighlights = async () => {
    if (!dashboardService.isConnected()) {
      setHighlightsError('Highlights are unavailable right now. Please try again later.');
      return;
    }
    setHighlightsLoading(true);
    setHighlightsError('');
    const res = await dashboardService.generateHighlights({ languageCode: 'en-IN' });
    setHighlightsLoading(false);
    if (!res.ok) {
      setHighlightsError(res.error || 'Could not generate highlights right now.');
      return;
    }
    setHighlightsResult(res.data);
  };

  const handleRouteSubmit = async (e) => {
    e.preventDefault();
    const cleaned = routeQuery.trim();
    if (cleaned.length < 2) return;
    if (!dashboardService.isConnected()) {
      setRouteError('Smart routing is unavailable right now. Use the sidebar to jump to any page.');
      return;
    }
    setRouteLoading(true);
    setRouteError('');
    setRouteResult(null);
    const res = await dashboardService.routeRequest(cleaned);
    setRouteLoading(false);
    if (!res.ok || !res.data) {
      setRouteError(res.error || 'Could not classify your request right now.');
      return;
    }
    setRouteResult(res.data);
  };

  const hasSearch = searchQuery.trim().length > 0;

  return (
    <div className="space-y-8 pb-10">
      {/* Clean Page Header */}
      <section className="space-y-5 border-b border-beige-border pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-taupe">
              {spaceName}
              <span className="mx-2 text-sand-strong" aria-hidden="true">·</span>
              {todayLabel}
            </p>
            <h1 className="mt-1 font-serif text-3xl font-medium tracking-tight text-plum-ink sm:text-[34px]">
              {t(getGreetingKey())}, {firstName}.
            </h1>
            <p className="mt-1 text-sm text-umber max-w-xl">
              {t('dashboard.sanctuarySub')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchDashboard({ isManualRefresh: true })}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-3 py-2 text-xs font-medium text-umber transition-colors hover:border-sand-strong hover:text-espresso disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? t('dashboard.refreshing') : t('dashboard.refresh')}
            </button>
            <Link
              to="/record"
              className="inline-flex items-center gap-1.5 rounded-lg bg-lavender px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-lavender-hover whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5" />
              {t('dashboard.recordMemory')}
            </Link>
          </div>
        </div>

        {/* Secondary Quick Links + Compact Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/gallery"
              className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-3 py-1.5 text-xs font-medium text-umber transition-colors hover:border-sand-strong hover:text-espresso whitespace-nowrap"
            >
              <ImagePlus className="h-3.5 w-3.5 text-taupe" />
              {t('dashboard.uploadPhoto')}
            </Link>
            <Link
              to="/members"
              className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-3 py-1.5 text-xs font-medium text-umber transition-colors hover:border-sand-strong hover:text-espresso whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5 text-taupe" />
              {t('dashboard.addMember')}
            </Link>
            <Link
              to="/timeline"
              className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border bg-warm-white px-3 py-1.5 text-xs font-medium text-umber transition-colors hover:border-sand-strong hover:text-espresso whitespace-nowrap"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-taupe" />
              {t('dashboard.addEvent')}
            </Link>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-taupe" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('dashboard.searchPlaceholder')}
              aria-label="Filter dashboard memories and photos"
              className="w-full rounded-lg border border-beige-border bg-warm-white py-1.5 pl-8 pr-8 text-xs text-plum-ink placeholder:text-taupe/75 outline-none focus:border-lavender"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear dashboard search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-taupe hover:text-plum-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Error Banner with Retry */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sienna/30 bg-apricot/40 px-5 py-3.5 text-sm text-plum-ink"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-sienna" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchDashboard({ isManualRefresh: true })}
            className="rounded-lg border border-beige-border bg-warm-white px-3 py-1.5 text-xs font-medium text-plum-ink hover:border-lavender-border cursor-pointer"
          >
            {t('dashboard.retry')}
          </button>
        </div>
      )}

      {/* Four Statistic Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} loading={loading} />
        ))}
      </section>

      {/* Recent Family Memories */}
      <RecentMemoriesSection
        memories={filteredMemories}
        loading={loading}
        emptyTitle={hasSearch ? t('dashboard.noMemMatch') : t('dashboard.noMemYet')}
        emptyDescription={
          hasSearch ? t('dashboard.tryAnotherSearch') : t('dashboard.noMemDesc')
        }
        onToggleBookmark={
          onToggleBookmark
            ? (id) => {
                const target = memories.find((m) => m.id === id);
                onToggleBookmark(id);
                onShowToast?.(
                  target?.isBookmarked ? t('common.unsavedNotice') : t('common.savedNotice')
                );
              }
            : undefined
        }
        onDeleteMemory={handleDeleteMemory}
      />

      {/* Recently Uploaded Family Photos */}
      <RecentPhotosSection
        photos={filteredPhotos}
        loading={loading}
        emptyTitle={hasSearch ? t('dashboard.noPhotosMatch') : t('dashboard.noPhotosYet')}
        emptyDescription={
          hasSearch ? t('dashboard.tryAnotherSearch') : t('dashboard.noPhotosDesc')
        }
        onTogglePhotoFavorite={handleTogglePhotoFavorite}
        onDeletePhoto={handleDeletePhoto}
      />

      {/* Upcoming Events + Recent Family Activities */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <UpcomingEventsCard events={resolvedEvents} loading={loading} />
        </div>
        <div className="lg:col-span-6">
          <RecentActivityCard activities={resolvedActivities} loading={loading} />
        </div>
      </section>

      {/* On-Demand Family Highlights & Quick Navigation */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-beige-border bg-warm-white p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-medium text-plum-ink">
                {t('dashboard.highlightsTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-taupe">
                {t('dashboard.highlightsSub')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateHighlights}
              disabled={highlightsLoading}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-lavender px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-lavender-hover disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {highlightsLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {highlightsLoading ? t('dashboard.summarizing') : t('dashboard.generateHighlights')}
            </button>
          </div>

          {highlightsError && (
            <p className="mt-4 rounded-lg border border-sienna/20 bg-ivory px-3.5 py-2.5 text-xs text-umber">
              {highlightsError}
            </p>
          )}

          {highlightsResult ? (
            <div className="mt-4 space-y-3 rounded-lg bg-ivory p-4">
              <p className="text-sm leading-relaxed text-plum-ink">{highlightsResult.summary}</p>
              {Array.isArray(highlightsResult.highlights) && highlightsResult.highlights.length > 0 && (
                <ul className="space-y-1.5 text-xs text-umber">
                  {highlightsResult.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-lavender" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            !highlightsError && (
              <p className="mt-4 text-xs text-taupe">
                {t('dashboard.highlightsHint')}
              </p>
            )
          )}
        </div>

        <div className="flex flex-col rounded-xl border border-beige-border bg-warm-white p-6 lg:col-span-5">
          <h2 className="font-serif text-lg font-medium text-plum-ink">
            {t('dashboard.routerTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-taupe">
            {t('dashboard.routerSub')}
          </p>

          <form onSubmit={handleRouteSubmit} className="mt-4 flex gap-2">
            <input
              type="text"
              value={routeQuery}
              onChange={(e) => setRouteQuery(e.target.value)}
              placeholder={t('dashboard.routerPlaceholder')}
              aria-label={t('dashboard.routerTitle')}
              className="min-w-0 flex-1 rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-xs text-plum-ink placeholder:text-taupe/75 outline-none focus:border-lavender"
            />
            <button
              type="submit"
              disabled={routeLoading || routeQuery.trim().length < 2}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-lavender-border bg-lavender-soft px-3 py-2 text-xs font-medium text-lavender transition-colors hover:bg-lavender hover:text-white disabled:opacity-50 cursor-pointer"
            >
              {routeLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('dashboard.routeBtn')}
            </button>
          </form>

          {routeError && (
            <p className="mt-3 rounded-xl border border-sienna/25 bg-apricot/35 px-3 py-2 text-xs text-plum-ink">
              {routeError}
            </p>
          )}

          {routeResult && typeof routeResult.route === 'string' && routeResult.route.startsWith('/') && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-lavender-border bg-ivory px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-plum-ink">
                  {routeResult.feature_label}
                </p>
                <p className="truncate text-[11px] text-taupe">{routeResult.reason}</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(routeResult.route)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-lavender px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-lavender-hover cursor-pointer"
              >
                {t('dashboard.openBtn')}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          )}

          <p className="mt-auto pt-4 text-[11px] text-taupe">
            {t('dashboard.routerFooterPrefix')}{' '}
            <Link to="/settings" className="font-medium text-lavender hover:text-lavender-hover">
              {t('dashboard.routerFooterLink')}
            </Link>{' '}
            {t('dashboard.routerFooterSuffix')}
          </p>
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
