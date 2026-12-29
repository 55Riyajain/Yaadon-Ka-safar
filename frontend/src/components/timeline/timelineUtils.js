// Shared helpers and constants for Feature 05: Family Timeline.
// Contains zero fictional/hardcoded family events.

export const EVENT_CATEGORIES = [
  'Birthday',
  'Wedding',
  'Anniversary',
  'Family Trip',
  'Festival',
  'Graduation',
  'Family Reunion',
  'Life Milestone',
  'Other',
];

export const GENERATION_GROUPS = [
  'Grandparents',
  'Parents',
  'Younger Generation',
  'Children & Grandchildren',
];

export const CATEGORY_STYLE = {
  Birthday: 'bg-apricot text-sienna border-apricot-deep',
  Wedding: 'bg-apricot-deep/75 text-chestnut border-sand-strong',
  Anniversary: 'bg-apricot/80 text-sienna border-apricot-deep',
  'Family Trip': 'bg-parchment text-umber border-sand-strong',
  Festival: 'bg-[#F8EFE2] text-[#8E5D28] border-[#ECDAC0]',
  Graduation: 'bg-linen text-chestnut border-sand-strong',
  'Family Reunion': 'bg-beige text-chestnut border-beige-border',
  'Life Milestone': 'bg-apricot/65 text-espresso border-apricot-deep',
  Other: 'bg-beige/70 text-umber border-beige-border',
};

export function formatEventDate(dateStr) {
  if (!dateStr) return '';
  try {
    const dt = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return String(dateStr);
    return dt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return String(dateStr);
  }
}

export function deriveCityFromLocation(location = '', explicitCity = '') {
  if (explicitCity && explicitCity.trim()) return explicitCity.trim();
  if (location && location.trim()) return location.split(',')[0].trim();
  return '';
}

export function mapApiEventToUi(api) {
  return {
    id: api.id,
    workspaceId: api.workspace_id,
    title: api.title,
    category: api.category || 'Life Milestone',
    eventDate: api.event_date || '',
    year: api.year || (api.event_date ? parseInt(api.event_date.slice(0, 4), 10) : null),
    location: api.location || '',
    city: api.city || deriveCityFromLocation(api.location),
    generation: api.generation || '',
    description: api.description || '',
    aiStory: api.ai_story || '',
    aiSummary: api.ai_summary || '',
    translatedDescription: api.translated_description || '',
    translatedLanguage: api.translated_language || '',
    isMilestone: Boolean(api.is_milestone),
    source: api.source || 'manual',
    familyMembers: (api.family_members || []).map((m) => ({
      id: m.family_member_id,
      name: m.name,
      relation: m.relation || '',
      generation: m.generation || '',
      photoUrl: m.photo_url || '',
    })),
    photos: (api.photos || []).map((p) => ({
      id: p.id,
      photoId: p.photo_id || null,
      mediaUrl: p.media_url || '',
      caption: p.caption || '',
      mimeType: p.mime_type || '',
    })),
    memories: (api.memories || []).map((mem) => ({
      id: mem.memory_id,
      title: mem.title,
      memoryDate: mem.memory_date || '',
      memberName: mem.member_name || '',
      language: mem.language || '',
      summary: mem.summary || '',
    })),
    createdAt: api.created_at || '',
    updatedAt: api.updated_at || '',
    _fromApi: true,
  };
}

export function computeLocalTimelineOverview(events = []) {
  const totalEvents = events.length;
  const totalMilestones = events.filter((e) => e.isMilestone).length;
  const years = events.map((e) => e.year).filter((y) => Number.isFinite(y));
  const earliestYear = years.length ? Math.min(...years) : null;
  const latestYear = years.length ? Math.max(...years) : null;
  const yearsCovered =
    earliestYear !== null && latestYear !== null ? latestYear - earliestYear + 1 : 0;

  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentEventsCount = events.filter((e) => {
    if (!e.createdAt) return false;
    const t = new Date(e.createdAt).getTime();
    return Number.isFinite(t) && t >= cutoff;
  }).length;

  return {
    totalEvents,
    totalMilestones,
    yearsCovered,
    earliestYear,
    latestYear,
    recentEventsCount,
  };
}

const LOCAL_STORAGE_PREFIX = 'yks_timeline_events_v2:';

function timelineKey(accountEmail) {
  const norm = String(accountEmail || '').trim().toLowerCase();
  return norm ? `${LOCAL_STORAGE_PREFIX}${norm}` : '';
}

export function loadLocalEvents(accountEmail) {
  const key = timelineKey(accountEmail);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalEvents(events, accountEmail) {
  const key = timelineKey(accountEmail);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(events));
  } catch {
    // Ignore storage quota issues
  }
}
