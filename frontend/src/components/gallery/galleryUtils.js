// Shared constants and pure utilities for the Family Heritage Gallery.

export const GENERATIONS = [
  {
    value: 'Grandparents',
    label: 'Grandparents',
    subtitle: 'Foundational stories, early portraits, and family roots',
  },
  {
    value: 'Parents',
    label: 'Parents',
    subtitle: 'Weddings, careers, home life, and growing years',
  },
  {
    value: 'Current Generation',
    label: 'Current Generation',
    subtitle: 'Siblings, cousins, reunions, and everyday milestones',
  },
  {
    value: 'Grandchildren',
    label: 'Grandchildren',
    subtitle: 'New beginnings, school memories, and future keepsakes',
  },
];

export const LIFE_CHAPTERS = [
  'Childhood',
  'School & Youth',
  'Marriage & Home',
  'Festivals & Traditions',
  'Family Trips',
  'Milestones & Career',
  'Letters & Records',
  'Everyday Moments',
];

export const EVENT_PRESETS = [
  'Wedding',
  'Birthday',
  'Anniversary',
  'Diwali',
  'Holi',
  'Eid',
  'Reunion',
  'Graduation',
  'Pilgrimage',
  'New Home',
  'Festival',
  'Historical Record',
];

export const TRANSLATE_LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { code: 'bn-IN', label: 'Bengali (বাংলা)' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்)' },
  { code: 'te-IN', label: 'Telugu (తెలుగు)' },
  { code: 'mr-IN', label: 'Marathi (मराठी)' },
  { code: 'gu-IN', label: 'Gujarati (ગુજરાતી)' },
  { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'ml-IN', label: 'Malayalam (മലയാളം)' },
  { code: 'pa-IN', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { code: 'od-IN', label: 'Odia (ଓଡ଼ିଆ)' },
];

export const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
export const ALLOWED_UPLOAD_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];

export function isPdfFile(fileOrItem) {
  if (!fileOrItem) return false;
  if (fileOrItem.itemType === 'document') return true;
  const mime = String(fileOrItem.mimeType || fileOrItem.type || '').toLowerCase();
  if (mime === 'application/pdf') return true;
  const name = String(fileOrItem.name || fileOrItem.fileName || '').toLowerCase();
  if (name.endsWith('.pdf')) return true;
  const src = String(fileOrItem.imageUrl || fileOrItem.mediaUrl || '');
  return src.startsWith('data:application/pdf');
}

export function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export async function computeFileHash(file) {
  if (!file || typeof crypto === 'undefined' || !crypto.subtle) return '';
  try {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export function normalizePhotoGeneration(photo) {
  const raw = String(photo?.generation || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.includes('grandparent')) return 'Grandparents';
  if (raw.includes('grandchild') || raw.includes('children & grandchild')) return 'Grandchildren';
  if (raw.includes('parent') || raw.includes('older')) return 'Parents';
  if (raw.includes('current') || raw.includes('younger') || raw.includes('sibling')) {
    return 'Current Generation';
  }
  return photo.generation;
}

export function getDuplicateIds(photos = []) {
  const byHash = new Map();
  for (const photo of photos) {
    const key = photo?.fileHash || photo?.file_hash;
    if (!key) continue;
    const list = byHash.get(key) || [];
    list.push(photo.id);
    byHash.set(key, list);
  }
  const duplicates = new Set();
  for (const ids of byHash.values()) {
    if (ids.length > 1) {
      ids.forEach((id) => duplicates.add(id));
    }
  }
  for (const photo of photos) {
    if (photo?.isDuplicate || photo?.is_duplicate) {
      duplicates.add(photo.id);
    }
  }
  return duplicates;
}

export function getMissingInfoFlags(photo) {
  const missing = [];
  if (!photo?.photoDate && !photo?.year) missing.push('Date');
  if (!String(photo?.caption || photo?.story || photo?.description || '').trim()) {
    missing.push('Story or caption');
  }
  if (!String(photo?.location || '').trim()) missing.push('Location');
  const hasPeople =
    (Array.isArray(photo?.people) && photo.people.length > 0) || Boolean(photo?.memberId);
  if (!hasPeople) missing.push('Family member');
  if (!String(photo?.event || photo?.eventName || '').trim()) missing.push('Event');
  return missing;
}

export function getOnThisDayPhotos(photos = [], referenceDate = new Date()) {
  const month = referenceDate.getMonth() + 1;
  const day = referenceDate.getDate();
  const year = referenceDate.getFullYear();

  return photos
    .filter((photo) => {
      const raw = String(photo?.photoDate || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
      const [py, pm, pd] = raw.split('-').map(Number);
      return pm === month && pd === day && py < year;
    })
    .map((photo) => {
      const py = Number(String(photo.photoDate).slice(0, 4));
      return { ...photo, yearsAgo: year - py };
    })
    .sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
}

export function getCapsuleStatus(photo, referenceDate = new Date()) {
  if (!photo?.isCapsule) return { isLocked: false, label: '', daysRemaining: 0 };
  const raw = String(photo?.unlockDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return { isLocked: false, label: 'Open date not set', daysRemaining: 0 };
  }
  const todayIso = `${referenceDate.getFullYear()}-${String(
    referenceDate.getMonth() + 1
  ).padStart(2, '0')}-${String(referenceDate.getDate()).padStart(2, '0')}`;
  const isLocked = raw > todayIso;
  const diffMs = new Date(`${raw}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime();
  const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  return {
    isLocked,
    daysRemaining,
    label: isLocked
      ? daysRemaining === 1
        ? 'Opens tomorrow'
        : `Opens in ${daysRemaining} days`
      : 'Capsule unlocked',
  };
}

export function formatCompleteDate(photo) {
  const raw = String(photo?.photoDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const dt = new Date(`${raw}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
  }
  if (photo?.year) return String(photo.year);
  return 'Date unknown';
}

export function extractDocAiText(payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (typeof payload.extracted_text === 'string' && payload.extracted_text.trim()) {
    return payload.extracted_text.trim();
  }
  if (typeof payload.text === 'string' && payload.text.trim()) return payload.text.trim();
  if (typeof payload.markdown === 'string' && payload.markdown.trim()) {
    return payload.markdown.trim();
  }
  if (typeof payload.content === 'string' && payload.content.trim()) return payload.content.trim();
  const results = payload.results || payload.data || payload.pages;
  if (Array.isArray(results)) {
    return results
      .map((entry) =>
        typeof entry === 'string'
          ? entry
          : entry?.markdown || entry?.text || entry?.content || ''
      )
      .filter(Boolean)
      .join('\n\n')
      .trim();
  }
  if (results && typeof results === 'object') {
    if (typeof results.markdown === 'string') return results.markdown.trim();
    if (typeof results.text === 'string') return results.text.trim();
    if (typeof results.content === 'string') return results.content.trim();
  }
  return '';
}

export function mapBackendGalleryItem(item) {
  if (!item) return null;
  return {
    id: item.id,
    backendId: item.id,
    title: item.title || 'Untitled memory',
    caption: item.caption || '',
    story: item.story || '',
    description: item.caption || item.story || '',
    itemType: item.item_type === 'document' ? 'document' : 'photo',
    imageUrl: item.media_url || '',
    restoredImageUrl: item.restored_url || '',
    mimeType: item.mime_type || '',
    fileSize: item.file_size || 0,
    fileHash: item.file_hash || '',
    isDuplicate: Boolean(item.is_duplicate),
    albumId: item.album_id || '',
    memberId: item.family_member_id || '',
    linkedMemoryId: item.linked_memory_id || '',
    generation: item.generation || '',
    lifeChapter: item.life_chapter || '',
    event: item.event_name || '',
    location: item.location || '',
    photoDate: item.photo_date || '',
    year: item.year ? String(item.year) : '',
    people: Array.isArray(item.people) ? item.people : [],
    extractedText: item.extracted_text || '',
    translatedText: item.translated_text || '',
    translatedLanguage: item.translated_language || '',
    voiceDescription: item.voice_description || '',
    isFavorite: Boolean(item.is_favorite),
    isCapsule: Boolean(item.is_capsule),
    unlockDate: item.unlock_date || '',
    dedicatedTo: item.dedicated_to || '',
    capsuleMessage: item.capsule_message || '',
    createdAt: item.created_at || new Date().toISOString(),
  };
}

export const PHOTO_CATEGORIES = [
  'Childhood',
  'Grandparents',
  'Weddings',
  'Festivals',
  'Family Trips',
  'Portraits',
  'Ancestral Home',
  'Milestones',
  'Everyday Life',
  'Letters & Documents',
];

export const ALBUM_PRESETS = [
  { name: 'Childhood', description: 'School days, playful summers, and growing years', category: 'Childhood' },
  { name: 'Grandparents', description: 'Portraits, wisdom, and early family roots', category: 'Grandparents' },
  { name: 'Weddings', description: 'Ceremonies, blessings, and family celebrations', category: 'Weddings' },
  { name: 'Festivals', description: 'Diwali, Holi, Eid, and cherished traditions', category: 'Festivals' },
  { name: 'Family Trips', description: 'Holidays, pilgrimages, and journeys together', category: 'Family Trips' },
];

export function mapBackendPhoto(item) {
  if (!item) return null;
  const memberIds = Array.isArray(item.family_members)
    ? item.family_members.map((m) => m.family_member_id)
    : [];
  const albumIds = Array.isArray(item.albums) ? item.albums.map((a) => a.id) : [];
  const stories = Array.isArray(item.stories) ? item.stories : [];
  return {
    id: item.id,
    backendId: item.id,
    apiVersion: 'photos',
    title: item.title || 'Untitled memory',
    description: item.description || item.caption || '',
    caption: item.caption || '',
    story: item.primary_story || (stories[0]?.story_text ?? ''),
    stories,
    itemType: item.item_type === 'document' ? 'document' : 'photo',
    category: item.category || '',
    imageUrl: item.media_url || '',
    restoredImageUrl: item.restored_url || '',
    mimeType: item.mime_type || '',
    fileName: item.original_filename || '',
    fileSize: item.file_size || 0,
    fileHash: item.file_hash || '',
    isDuplicate: Boolean(item.is_duplicate),
    albumId: albumIds[0] || '',
    albumIds,
    albums: Array.isArray(item.albums) ? item.albums : [],
    memberId: memberIds[0] || '',
    familyMemberIds: memberIds,
    familyMembers: Array.isArray(item.family_members) ? item.family_members : [],
    linkedMemoryId: item.linked_memory_id || '',
    linkedMemoryTitle: item.linked_memory_title || '',
    generation: item.generation || '',
    lifeChapter: item.life_chapter || '',
    event: item.event_name || '',
    location: item.location || '',
    city: item.city || (item.location ? String(item.location).split(',')[0].trim() : ''),
    photoDate: item.event_date || '',
    year: item.year ? String(item.year) : '',
    tags: Array.isArray(item.tags) ? item.tags : [],
    people: Array.isArray(item.people) ? item.people : [],
    extractedText: item.extracted_text || '',
    translatedText: item.translated_text || '',
    translatedLanguage: item.translated_language || '',
    voiceDescription: item.voice_description || '',
    isFavorite: Boolean(item.is_favorite),
    isCapsule: Boolean(item.is_capsule),
    unlockDate: item.unlock_date || '',
    dedicatedTo: item.dedicated_to || '',
    capsuleMessage: item.capsule_message || '',
    createdAt: item.created_at || new Date().toISOString(),
  };
}

export function mapBackendAlbum(album) {
  if (!album) return null;
  return {
    id: album.id,
    backendId: album.id,
    apiVersion: 'albums',
    name: album.name,
    description: album.description || '',
    category: album.category || '',
    coverPhotoId: album.cover_photo_id || '',
    coverUrl: album.cover_url || '',
    photoCount: album.photo_count || 0,
    photoIds: Array.isArray(album.photo_ids) ? album.photo_ids : [],
    createdAt: album.created_at || new Date().toISOString(),
  };
}

export function getPhotoAlbumIds(photo) {
  if (Array.isArray(photo?.albumIds) && photo.albumIds.length > 0) return photo.albumIds;
  if (photo?.albumId) return [photo.albumId];
  return [];
}

export function photoBelongsToAlbum(photo, albumId) {
  if (!albumId) return true;
  return getPhotoAlbumIds(photo).includes(albumId);
}
