import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarHeart,
  Clock,
  Edit3,
  FileText,
  FolderOpen,
  FolderPlus,
  Heart,
  ImagePlus,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  MapPin,
  Search,
  Sparkles,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import {
  ALBUM_PRESETS,
  GENERATIONS,
  formatCompleteDate,
  getCapsuleStatus,
  getDuplicateIds,
  getMissingInfoFlags,
  getOnThisDayPhotos,
  getPhotoAlbumIds,
  isPdfFile,
  mapBackendAlbum,
  mapBackendGalleryItem,
  mapBackendPhoto,
  normalizePhotoGeneration,
  photoBelongsToAlbum,
} from '../components/gallery/galleryUtils';
import { GalleryOverviewBar } from '../components/gallery/GalleryOverviewBar';
import { GalleryUploadModal } from '../components/gallery/GalleryUploadModal';
import { AlbumManagerModal } from '../components/gallery/AlbumManagerModal';
import { PhotoLightbox } from '../components/gallery/PhotoLightbox';
import { PhotoRestoreModal } from '../components/gallery/PhotoRestoreModal';
import { SaveDeleteBar } from '../components/SaveDeleteBar';
import { useLanguage } from '../i18n/LanguageContext';

const TABS = [
  { id: 'all', label: 'All Photographs' },
  { id: 'albums', label: 'Albums' },
  { id: 'generations', label: 'Generations' },
  { id: 'documents', label: 'Document Studio' },
  { id: 'on-this-day', label: 'On This Day' },
  { id: 'capsules', label: 'Time Capsules' },
];

export function FamilyGallery({
  photos = [],
  albums = [],
  members = [],
  relationships = [],
  memories = [],
  onAddPhoto,
  onUpdatePhoto,
  onAddAlbum,
  onDeleteAlbum,
  onAddMemory,
  onToggleFavorite,
  onDeletePhoto,
  onShowToast,
}) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState('all');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'favorites'

  const [searchQuery, setSearchQuery] = useState('');
  const [aiMatchedIds, setAiMatchedIds] = useState(null);
  const [aiSearchNote, setAiSearchNote] = useState('');
  const [aiSearchError, setAiSearchError] = useState('');
  const [aiSearching, setAiSearching] = useState(false);

  const [filterAlbumId, setFilterAlbumId] = useState('');
  const [filterGeneration, setFilterGeneration] = useState('');
  const [filterPerson, setFilterPerson] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterCity, setFilterCity] = useState('');
  const [filterIssue, setFilterIssue] = useState(''); // '' | 'missing' | 'duplicates' | 'favorites' | 'recent'

  const [backendLoading, setBackendLoading] = useState(false);
  const [backendError, setBackendError] = useState('');
  const [backendPhotos, setBackendPhotos] = useState([]);
  const [backendAlbums, setBackendAlbums] = useState([]);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState('photo');
  const [selectedPhotoId, setSelectedPhotoId] = useState(null);
  const [restorePhoto, setRestorePhoto] = useState(null);
  const [albumModalState, setAlbumModalState] = useState({ open: false, album: null });

  const backendConnected = hasAccessToken();

  // Load real photos & albums from FastAPI + Supabase Storage / PostgreSQL
  useEffect(() => {
    if (!backendConnected) return undefined;
    let active = true;
    const loadFromBackend = async () => {
      setBackendLoading(true);
      setBackendError('');
      const [photosRes, legacyRes, albumsRes, legacyAlbumsRes] = await Promise.all([
        sarvamApi.listPhotos({ sort: 'newest' }),
        sarvamApi.listGalleryItems(),
        sarvamApi.listAlbums(),
        sarvamApi.listGalleryAlbums(),
      ]);
      if (!active) return;

      const combinedPhotos = [];
      if (photosRes.ok && Array.isArray(photosRes.data)) {
        photosRes.data.forEach((raw) => {
          const mapped = mapBackendPhoto(raw);
          if (mapped) combinedPhotos.push(mapped);
        });
      }
      if (legacyRes.ok && Array.isArray(legacyRes.data)) {
        legacyRes.data.forEach((raw) => {
          const mapped = mapBackendGalleryItem(raw);
          if (mapped) combinedPhotos.push(mapped);
        });
      }
      if (!photosRes.ok && !legacyRes.ok) {
        setBackendError(photosRes.error || 'Could not load photographs right now.');
      }
      setBackendPhotos(combinedPhotos);

      const combinedAlbums = [];
      if (albumsRes.ok && Array.isArray(albumsRes.data)) {
        albumsRes.data.forEach((raw) => {
          const mapped = mapBackendAlbum(raw);
          if (mapped) combinedAlbums.push(mapped);
        });
      }
      if (legacyAlbumsRes.ok && Array.isArray(legacyAlbumsRes.data)) {
        legacyAlbumsRes.data.forEach((a) => {
          combinedAlbums.push({
            id: a.id,
            backendId: a.id,
            apiVersion: 'legacy',
            name: a.name,
            description: a.description || '',
            category: '',
            photoCount: a.item_count || 0,
            photoIds: [],
            createdAt: a.created_at,
          });
        });
      }
      setBackendAlbums(combinedAlbums);
      setBackendLoading(false);
    };
    loadFromBackend();
    return () => {
      active = false;
    };
  }, [backendConnected]);

  const allPhotos = useMemo(() => {
    const map = new Map();
    for (const item of backendPhotos) map.set(item.id, item);
    for (const item of photos) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values());
  }, [backendPhotos, photos]);

  const allAlbums = useMemo(() => {
    const map = new Map();
    for (const album of backendAlbums) map.set(album.id, album);
    for (const album of albums) {
      if (!map.has(album.id)) map.set(album.id, album);
    }
    return Array.from(map.values());
  }, [backendAlbums, albums]);

  // Derived Overview stats & filter facets
  const duplicateIds = useMemo(() => getDuplicateIds(allPhotos), [allPhotos]);
  const onThisDayPhotos = useMemo(() => getOnThisDayPhotos(allPhotos), [allPhotos]);
  const documentItems = useMemo(() => allPhotos.filter((p) => isPdfFile(p)), [allPhotos]);
  const capsuleItems = useMemo(() => allPhotos.filter((p) => p.isCapsule), [allPhotos]);
  const missingInfoCount = useMemo(
    () => allPhotos.filter((p) => getMissingInfoFlags(p).length > 0).length,
    [allPhotos]
  );

  const membersFeaturedCount = useMemo(() => {
    const peopleSet = new Set();
    allPhotos.forEach((p) => {
      (p.people || []).forEach((name) => {
        if (name?.trim()) peopleSet.add(name.trim().toLowerCase());
      });
      (p.familyMemberIds || []).forEach((id) => {
        if (id) peopleSet.add(`id:${id}`);
      });
      if (p.memberId) peopleSet.add(`id:${p.memberId}`);
    });
    return peopleSet.size;
  }, [allPhotos]);

  const recentUploadsCount = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return allPhotos.filter((p) => {
      const ts = p.createdAt ? new Date(p.createdAt).getTime() : 0;
      return ts >= cutoff;
    }).length;
  }, [allPhotos]);

  const uniquePeople = useMemo(() => {
    const set = new Set();
    members.forEach((m) => m.name?.trim() && set.add(m.name.trim()));
    allPhotos.forEach((p) => (p.people || []).forEach((n) => n?.trim() && set.add(n.trim())));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [members, allPhotos]);

  const uniqueYears = useMemo(() => {
    const set = new Set();
    allPhotos.forEach((p) => {
      const yr = p.year || (p.photoDate ? p.photoDate.slice(0, 4) : '');
      if (/^\d{4}$/.test(String(yr))) set.add(String(yr));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allPhotos]);

  const uniqueCities = useMemo(() => {
    const set = new Set();
    allPhotos.forEach((p) => {
      const c = p.city || (p.location ? String(p.location).split(',')[0].trim() : '');
      if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allPhotos]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cutoff30 = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const list = allPhotos.filter((photo) => {
      if (aiMatchedIds !== null && !aiMatchedIds.includes(photo.id)) return false;
      if (filterAlbumId && !photoBelongsToAlbum(photo, filterAlbumId)) return false;
      if (filterGeneration && normalizePhotoGeneration(photo) !== filterGeneration) return false;

      if (filterPerson) {
        const needle = filterPerson.toLowerCase();
        const matchesName = (photo.people || []).some((n) => n.toLowerCase() === needle);
        const matchesMember = (photo.familyMemberIds || []).some((mid) => {
          const found = members.find((m) => m.id === mid);
          return found?.name?.toLowerCase() === needle;
        });
        if (!matchesName && !matchesMember) return false;
      }

      if (filterYear) {
        const yr = String(photo.year || (photo.photoDate ? photo.photoDate.slice(0, 4) : ''));
        if (yr !== filterYear) return false;
      }

      if (filterCity) {
        const c = String(
          photo.city || (photo.location ? String(photo.location).split(',')[0].trim() : '')
        ).toLowerCase();
        if (c !== filterCity.toLowerCase() && !String(photo.location || '').toLowerCase().includes(filterCity.toLowerCase())) {
          return false;
        }
      }

      if (filterIssue === 'missing' && getMissingInfoFlags(photo).length === 0) return false;
      if (filterIssue === 'duplicates' && !duplicateIds.has(photo.id)) return false;
      if (filterIssue === 'favorites' && !photo.isFavorite) return false;
      if (filterIssue === 'recent') {
        const ts = photo.createdAt ? new Date(photo.createdAt).getTime() : 0;
        if (ts < cutoff30) return false;
      }

      if (q && aiMatchedIds === null) {
        const haystack = [
          photo.title,
          photo.description,
          photo.caption,
          photo.story,
          photo.location,
          photo.city,
          photo.category,
          photo.event,
          photo.lifeChapter,
          photo.generation,
          photo.year,
          photo.photoDate,
          photo.voiceDescription,
          photo.extractedText,
          photo.translatedText,
          ...(photo.tags || []),
          ...(photo.people || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'favorites' && Boolean(b.isFavorite) !== Boolean(a.isFavorite)) {
        return b.isFavorite ? 1 : -1;
      }
      const da = a.photoDate || (a.year ? `${a.year}-01-01` : '');
      const db = b.photoDate || (b.year ? `${b.year}-01-01` : '');
      if (sortBy === 'oldest') {
        if (da !== db) return (da || '9999').localeCompare(db || '9999');
        return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      }
      if (db !== da) return db.localeCompare(da);
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }, [
    allPhotos,
    aiMatchedIds,
    searchQuery,
    filterAlbumId,
    filterGeneration,
    filterPerson,
    filterYear,
    filterCity,
    filterIssue,
    sortBy,
    duplicateIds,
    members,
  ]);

  const selectedPhoto = useMemo(
    () => allPhotos.find((p) => p.id === selectedPhotoId) || null,
    [allPhotos, selectedPhotoId]
  );

  const hasActiveFilters = Boolean(
    filterAlbumId ||
      filterGeneration ||
      filterPerson ||
      filterYear ||
      filterCity ||
      filterIssue ||
      searchQuery.trim() ||
      aiMatchedIds !== null
  );

  const clearFilters = () => {
    setFilterAlbumId('');
    setFilterGeneration('');
    setFilterPerson('');
    setFilterYear('');
    setFilterCity('');
    setFilterIssue('');
    setSearchQuery('');
    setAiMatchedIds(null);
    setAiSearchNote('');
    setAiSearchError('');
  };

  const handleAiSearch = async () => {
    const query = searchQuery.trim();
    if (!query) {
      setAiMatchedIds(null);
      setAiSearchNote('');
      setAiSearchError('');
      return;
    }
    setAiSearching(true);
    setAiSearchError('');
    setAiSearchNote('');
    const catalogPayload = allPhotos.slice(0, 60).map((item) => ({
      id: item.id,
      title: item.title,
      people: (item.people || []).join(', '),
      event: item.event || '',
      date: item.photoDate || item.year || '',
      location: item.location || item.city || '',
      generation: normalizePhotoGeneration(item),
      type: isPdfFile(item) ? 'document' : 'photo',
      text: [item.description, item.caption, item.story, item.voiceDescription, item.extractedText]
        .filter(Boolean)
        .join(' '),
    }));

    const res = await sarvamApi.aiSearchGallery(query, catalogPayload);
    setAiSearching(false);
    if (res.ok && res.data) {
      const ids = Array.isArray(res.data.matched_ids) ? res.data.matched_ids : [];
      setAiMatchedIds(ids);
      setAiSearchNote(
        res.data.explanation ||
          (ids.length
            ? `Found ${ids.length} matching keepsake${ids.length === 1 ? '' : 's'}.`
            : 'No matching keepsakes found.')
      );
      if (activeTab !== 'all') setActiveTab('all');
    } else {
      setAiMatchedIds(null);
      setAiSearchError(
        res.error || 'Smart search is unavailable right now. Standard filtering still works.'
      );
    }
  };

  const handleSaveUploaded = (savedItems) => {
    const itemsArray = Array.isArray(savedItems) ? savedItems : [savedItems];
    itemsArray.forEach((item) => onAddPhoto?.(item));
    const backendNew = itemsArray.filter((item) => item.backendId);
    if (backendNew.length) {
      setBackendPhotos((prev) => {
        const ids = new Set(backendNew.map((i) => i.id));
        return [...backendNew, ...prev.filter((p) => !ids.has(p.id))];
      });
    }
    onShowToast?.(
      itemsArray.length === 1
        ? `Added "${itemsArray[0].title}" to gallery`
        : `Uploaded ${itemsArray.length} keepsakes to gallery`
    );
  };

  const handleUpdateItem = (id, patch) => {
    onUpdatePhoto?.(id, patch);
    setBackendPhotos((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p
      )
    );
  };

  const handleDeleteItem = async (id) => {
    const target = allPhotos.find((p) => p.id === id);
    if (target?.backendId && backendConnected) {
      const res =
        target.apiVersion === 'photos'
          ? await sarvamApi.deletePhoto(target.backendId)
          : await sarvamApi.deleteGalleryItem(target.backendId);
      if (!res.ok) {
        onShowToast?.(res.error || 'Could not remove photo right now.');
        return;
      }
      setBackendPhotos((prev) => prev.filter((p) => p.id !== id));
    }
    onDeletePhoto?.(id);
    onShowToast?.('Photograph deleted');
  };

  const handleToggleFav = async (id) => {
    const target = allPhotos.find((p) => p.id === id);
    const nextFav = !target?.isFavorite;
    onToggleFavorite?.(id);
    setBackendPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, isFavorite: nextFav } : p))
    );
    if (target?.backendId && backendConnected) {
      if (target.apiVersion === 'photos') {
        await sarvamApi.togglePhotoFavorite(target.backendId, nextFav);
      } else {
        await sarvamApi.updateGalleryItem(target.backendId, { is_favorite: nextFav });
      }
    }
    onShowToast?.(nextFav ? t('common.savedNotice') : t('common.unsavedNotice'));
  };

  const handleTogglePhotoAlbum = async (photo, album) => {
    const currentIds = getPhotoAlbumIds(photo);
    const alreadyIn = currentIds.includes(album.id);
    const nextIds = alreadyIn
      ? currentIds.filter((id) => id !== album.id)
      : [...currentIds, album.id];

    handleUpdateItem(photo.id, { albumIds: nextIds, albumId: nextIds[0] || '' });

    if (backendConnected && photo.apiVersion === 'photos' && album.apiVersion === 'albums') {
      const res = alreadyIn
        ? await sarvamApi.removePhotoFromAlbum(album.id, photo.id)
        : await sarvamApi.addPhotosToAlbum(album.id, [photo.id]);
      if (!res.ok) {
        onShowToast?.(res.error || 'Could not update album membership.');
        return;
      }
      setBackendAlbums((prev) =>
        prev.map((a) => {
          if (a.id !== album.id) return a;
          const nextPhotoIds = alreadyIn
            ? (a.photoIds || []).filter((pid) => pid !== photo.id)
            : Array.from(new Set([...(a.photoIds || []), photo.id]));
          return { ...a, photoIds: nextPhotoIds, photoCount: nextPhotoIds.length };
        })
      );
    }
    onShowToast?.(
      alreadyIn ? `Removed from "${album.name}"` : `Added to "${album.name}"`
    );
  };

  const handleSaveAlbum = async ({
    album,
    name,
    description,
    category,
    selectedPhotoIds,
    initialPhotoIds,
  }) => {
    const toAdd = selectedPhotoIds.filter((id) => !initialPhotoIds.includes(id));
    const toRemove = initialPhotoIds.filter((id) => !selectedPhotoIds.includes(id));

    if (album) {
      if (backendConnected && album.apiVersion === 'albums') {
        const res = await sarvamApi.updateAlbum(album.id, { name, description, category });
        if (!res.ok) throw new Error(res.error || 'Failed to update album.');
        const backendToAdd = toAdd.filter((id) => allPhotos.find((p) => p.id === id)?.apiVersion === 'photos');
        if (backendToAdd.length) {
          await sarvamApi.addPhotosToAlbum(album.id, backendToAdd);
        }
        for (const pid of toRemove) {
          if (allPhotos.find((p) => p.id === pid)?.apiVersion === 'photos') {
            await sarvamApi.removePhotoFromAlbum(album.id, pid);
          }
        }
        setBackendAlbums((prev) =>
          prev.map((a) =>
            a.id === album.id
              ? { ...a, name, description, category, photoIds: selectedPhotoIds, photoCount: selectedPhotoIds.length }
              : a
          )
        );
      }
      toAdd.forEach((pid) => {
        const p = allPhotos.find((x) => x.id === pid);
        const ids = Array.from(new Set([...getPhotoAlbumIds(p), album.id]));
        handleUpdateItem(pid, { albumIds: ids, albumId: ids[0] || '' });
      });
      toRemove.forEach((pid) => {
        const p = allPhotos.find((x) => x.id === pid);
        const ids = getPhotoAlbumIds(p).filter((aid) => aid !== album.id);
        handleUpdateItem(pid, { albumIds: ids, albumId: ids[0] || '' });
      });
      onShowToast?.(`Updated album "${name}"`);
      return;
    }

    // Create new album
    if (backendConnected) {
      const res = await sarvamApi.createAlbum({ name, description: description || undefined, category: category || undefined });
      if (res.ok && res.data) {
        const mapped = mapBackendAlbum(res.data);
        const backendToAdd = selectedPhotoIds.filter((id) => allPhotos.find((p) => p.id === id)?.apiVersion === 'photos');
        if (backendToAdd.length) {
          await sarvamApi.addPhotosToAlbum(mapped.id, backendToAdd);
        }
        setBackendAlbums((prev) => [
          { ...mapped, photoIds: selectedPhotoIds, photoCount: selectedPhotoIds.length },
          ...prev,
        ]);
        selectedPhotoIds.forEach((pid) => {
          const p = allPhotos.find((x) => x.id === pid);
          const ids = Array.from(new Set([...getPhotoAlbumIds(p), mapped.id]));
          handleUpdateItem(pid, { albumIds: ids, albumId: ids[0] || '' });
        });
        onShowToast?.(`Created album "${name}"`);
        return;
      }
    }

    const created = onAddAlbum?.({ name, description, category });
    if (created?.id) {
      selectedPhotoIds.forEach((pid) => {
        const p = allPhotos.find((x) => x.id === pid);
        const ids = Array.from(new Set([...getPhotoAlbumIds(p), created.id]));
        handleUpdateItem(pid, { albumIds: ids, albumId: ids[0] || '' });
      });
    }
    onShowToast?.(`Created album "${name}"`);
  };

  const handleDeleteAlbumClick = async (album) => {
    if (album.backendId && backendConnected) {
      const res =
        album.apiVersion === 'albums'
          ? await sarvamApi.deleteAlbum(album.id)
          : await sarvamApi.deleteGalleryAlbum(album.id);
      if (res.ok) {
        setBackendAlbums((prev) => prev.filter((a) => a.id !== album.id));
        setBackendPhotos((prev) =>
          prev.map((p) => {
            const ids = getPhotoAlbumIds(p).filter((aid) => aid !== album.id);
            return { ...p, albumIds: ids, albumId: ids[0] || '' };
          })
        );
      }
    }
    onDeleteAlbum?.(album.id);
    if (filterAlbumId === album.id) setFilterAlbumId('');
    onShowToast?.(`Deleted album "${album.name}"`);
  };

  const handleQuickPresetAlbum = async (preset) => {
    await handleSaveAlbum({
      album: null,
      name: preset.name,
      description: preset.description,
      category: preset.category,
      selectedPhotoIds: [],
      initialPhotoIds: [],
    });
  };

  const handleConvertToMemory = async (photo) => {
    const content = (
      photo.story ||
      photo.extractedText ||
      photo.voiceDescription ||
      photo.description ||
      photo.caption ||
      ''
    ).trim();
    if (!content) {
      throw new Error('Add a story, voice note, or extracted document text first.');
    }

    if (photo.backendId && backendConnected && photo.apiVersion !== 'photos') {
      const res = await sarvamApi.convertGalleryToMemory(photo.backendId);
      if (res.ok && res.data?.memory_id) {
        handleUpdateItem(photo.id, { linkedMemoryId: res.data.memory_id });
        onAddMemory?.({
          id: res.data.memory_id,
          title: photo.title,
          description: photo.caption || content.slice(0, 260),
          story: photo.story || content,
          transcript: photo.voiceDescription || photo.extractedText || '',
          category: isPdfFile(photo) ? 'Letters' : photo.category || photo.lifeChapter || 'Family',
          location: photo.location || photo.city || '',
          date: photo.photoDate || photo.year || new Date().toISOString().slice(0, 10),
          language: 'en-IN',
          isFavorite: false,
        });
        return;
      }
    }

    const newMemory = onAddMemory?.({
      title: photo.title,
      description: photo.caption || content.slice(0, 260),
      story: photo.story || content,
      transcript: photo.voiceDescription || photo.extractedText || '',
      category: isPdfFile(photo) ? 'Letters' : photo.category || photo.lifeChapter || 'Family',
      location: photo.location || photo.city || '',
      date: photo.photoDate || photo.year || new Date().toISOString().slice(0, 10),
      language: 'en-IN',
      isFavorite: false,
    });
    if (newMemory?.id) {
      handleUpdateItem(photo.id, { linkedMemoryId: newMemory.id });
      if (backendConnected && photo.apiVersion === 'photos') {
        await sarvamApi.addPhotoStory(photo.id, {
          title: photo.title,
          story_text: content,
          source: 'manual',
        });
      }
    }
  };

  const openUploader = (mode = 'photo') => {
    setUploadMode(mode);
    setUploadOpen(true);
  };

  const renderMediaCard = (photo) => {
    const isDoc = isPdfFile(photo);
    const isDup = duplicateIds.has(photo.id);
    const missing = getMissingInfoFlags(photo);
    const capsule = getCapsuleStatus(photo);
    const previewSrc = photo.restoredImageUrl || photo.imageUrl;

    if (viewMode === 'list' && activeTab === 'all') {
      return (
        <div
          key={photo.id}
          onClick={() => setSelectedPhotoId(photo.id)}
          className="flex cursor-pointer flex-col gap-4 rounded-2xl border border-beige-border bg-warm-white p-4 shadow-[0_2px_10px_-6px_rgba(43,31,22,0.08)] transition hover:border-lavender-border sm:flex-row sm:items-center"
        >
          <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-2xl bg-beige sm:w-32">
            {capsule.isLocked ? (
              <div className="flex h-full w-full items-center justify-center bg-[#3B2E40] text-[#DFC9F0]">
                <Lock className="h-5 w-5" />
              </div>
            ) : isDoc ? (
              <div className="flex h-full w-full items-center justify-center text-sienna">
                <FileText className="h-8 w-8" />
              </div>
            ) : (
              <img src={previewSrc} alt={photo.title} className="h-full w-full object-cover" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-serif text-lg font-semibold text-plum-ink">
                {photo.title}
              </h3>
              {photo.category && (
                <span className="rounded-full bg-lavender-soft px-2 py-0.5 text-[10px] font-medium text-lavender">
                  {photo.category}
                </span>
              )}
              {isDup && (
                <span className="rounded-full bg-[#FFF2E6] px-2 py-0.5 text-[10px] font-semibold text-[#9C4221]">
                  Duplicate
                </span>
              )}
            </div>
            {(photo.caption || photo.description || photo.story) && (
              <p className="mt-1 line-clamp-1 text-xs text-taupe">
                {photo.caption || photo.description || photo.story}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-taupe">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-lavender" />
                {formatCompleteDate(photo)}
              </span>
              {(photo.city || photo.location) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-lavender" />
                  {photo.city || photo.location}
                </span>
              )}
              {photo.people?.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3 text-lavender" />
                  {photo.people.slice(0, 2).join(', ')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
            <SaveDeleteBar
              compact
              saved={Boolean(photo.isFavorite)}
              onSave={() => handleToggleFav(photo.id)}
              onDelete={() => handleDeleteItem(photo.id)}
            />
          </div>
        </div>
      );
    }

    return (
      <article
        key={photo.id}
        onClick={() => setSelectedPhotoId(photo.id)}
        className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-beige-border bg-warm-white shadow-[0_2px_12px_-6px_rgba(43,31,22,0.08)] transition duration-200 hover:-translate-y-0.5 hover:border-lavender-border"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-beige">
          {capsule.isLocked ? (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#3B2E40] p-4 text-center text-[#F6F1F7]">
              <Lock className="mb-2 h-7 w-7 text-[#DFC9F0]" />
              <p className="font-serif text-sm font-semibold">Sealed Time Capsule</p>
              <p className="mt-1 text-[11px] text-[#D8CBE0]">{capsule.label}</p>
            </div>
          ) : isDoc ? (
            <div className="flex h-full w-full flex-col items-center justify-center bg-ivory p-5 text-center">
              <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-warm-white text-sienna shadow-sm">
                <FileText className="h-6 w-6" />
              </div>
              <p className="line-clamp-2 text-xs font-medium text-chestnut">
                {photo.fileName || 'Family Document'}
              </p>
              {photo.extractedText && (
                <span className="mt-2 rounded-full bg-lavender-soft px-2.5 py-0.5 text-[10px] font-medium text-lavender">
                  Text extracted
                </span>
              )}
            </div>
          ) : (
            <img
              src={previewSrc}
              alt={photo.title}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          )}

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {photo.restoredImageUrl && !capsule.isLocked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-lavender/95 px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
                <Wand2 className="h-2.5 w-2.5" />
                Restored
              </span>
            )}
            {isDup && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF2E6]/95 px-2 py-0.5 text-[10px] font-semibold text-[#9C4221] shadow-sm">
                <AlertTriangle className="h-2.5 w-2.5" />
                Duplicate
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleFav(photo.id);
            }}
            className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-warm-white/95 shadow-sm transition ${
              photo.isFavorite ? 'text-sienna' : 'text-taupe hover:text-sienna'
            }`}
            aria-label="Favourite photograph"
          >
            <Heart className={`h-3.5 w-3.5 ${photo.isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="flex flex-1 flex-col p-4">
          <h3 className="line-clamp-1 font-serif text-lg font-semibold text-plum-ink">
            {photo.title}
          </h3>
          {(photo.caption || photo.description || photo.story) && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-taupe">
              {photo.caption || photo.description || photo.story}
            </p>
          )}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-[11px] text-taupe">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3 text-lavender" />
              {formatCompleteDate(photo)}
            </span>
            {photo.category ? (
              <span className="rounded-full bg-lavender-soft px-2 py-0.5 font-medium text-lavender">
                {photo.category}
              </span>
            ) : photo.generation ? (
              <span className="rounded-full bg-beige px-2 py-0.5 font-medium text-chestnut">
                {photo.generation}
              </span>
            ) : null}
          </div>
          {missing.length > 0 && (
            <p className="mt-2 border-t border-beige-border pt-2 text-[10px] text-[#9C6536]">
              Add: {missing.slice(0, 3).join(' · ')}
            </p>
          )}
          <SaveDeleteBar
            compact
            saved={Boolean(photo.isFavorite)}
            onSave={() => handleToggleFav(photo.id)}
            onDelete={() => handleDeleteItem(photo.id)}
            className="mt-3 pt-2.5 border-t border-beige-border"
          />
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-beige-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-plum-ink">
            Family Photo Gallery
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-taupe">
            Preserve family photographs, albums, and scanned letters across generations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openUploader('document')}
            className="inline-flex items-center gap-2 rounded-lg border border-beige-border bg-warm-white px-3.5 py-2 text-xs font-medium text-umber transition-colors hover:border-sand-strong hover:text-espresso cursor-pointer whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-taupe" />
            Add Letter / PDF
          </button>
          <button
            type="button"
            onClick={() => openUploader('photo')}
            className="inline-flex items-center gap-2 rounded-lg bg-lavender px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-lavender-hover cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="h-4 w-4" />
            Upload Photos
          </button>
        </div>
      </header>

      {/* Gallery Overview KPIs */}
      <GalleryOverviewBar
        totalPhotos={allPhotos.length}
        totalAlbums={allAlbums.length}
        membersFeatured={membersFeaturedCount}
        recentUploadsCount={recentUploadsCount}
        onOpenAlbums={() => setActiveTab('albums')}
        onFilterRecent={() => {
          setActiveTab('all');
          setFilterIssue('recent');
        }}
      />

      {/* Tabs */}
      <nav className="flex gap-1.5 overflow-x-auto border-b border-beige-border pb-2">
        {TABS.map((tab) => {
          const count =
            tab.id === 'albums'
              ? allAlbums.length
              : tab.id === 'documents'
                ? documentItems.length
                : tab.id === 'on-this-day'
                  ? onThisDayPhotos.length
                  : tab.id === 'capsules'
                    ? capsuleItems.length
                    : null;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
                activeTab === tab.id
                  ? 'bg-plum-ink text-white'
                  : 'text-chestnut hover:bg-beige hover:text-plum-ink'
              }`}
            >
              {tab.label}
              {count !== null && count > 0 ? ` (${count})` : ''}
            </button>
          );
        })}
      </nav>

      {backendLoading && (
        <div className="flex items-center gap-2 text-xs text-taupe">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-lavender" />
          Loading photographs…
        </div>
      )}

      {backendError && (
        <div className="rounded-2xl border border-[#F0D3B8] bg-[#FFF5EB] px-4 py-3 text-xs text-[#8C4A1C]">
          {backendError}
        </div>
      )}

      {/* ALL PHOTOGRAPHS TAB */}
      {activeTab === 'all' && (
        <div className="space-y-5">
          {/* Search + Filters + Sort */}
          <div className="space-y-3 rounded-2xl border border-beige-border bg-warm-white p-4 shadow-[0_2px_12px_-6px_rgba(43,31,22,0.06)]">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-taupe" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) {
                      setAiMatchedIds(null);
                      setAiSearchNote('');
                      setAiSearchError('');
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAiSearch();
                  }}
                  placeholder="Search photographs by title, person, year, city, or tags..."
                  className="w-full rounded-xl border border-beige-border bg-ivory py-2.5 pl-10 pr-4 text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleAiSearch}
                disabled={aiSearching || !searchQuery.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-lavender px-4 py-2.5 text-xs font-medium text-white transition hover:bg-lavender-hover disabled:opacity-55"
              >
                {aiSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                AI Search
              </button>
              <div className="inline-flex shrink-0 self-start rounded-xl border border-beige-border bg-ivory p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`rounded-lg p-1.5 transition ${
                    viewMode === 'grid' ? 'bg-warm-white text-lavender shadow-sm' : 'text-taupe'
                  }`}
                  aria-label="Grid view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`rounded-lg p-1.5 transition ${
                    viewMode === 'list' ? 'bg-warm-white text-lavender shadow-sm' : 'text-taupe'
                  }`}
                  aria-label="List view"
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>

            {aiSearchNote && (
              <p className="flex items-center gap-2 rounded-xl bg-lavender-soft px-3 py-2 text-xs text-plum-ink">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-lavender" />
                {aiSearchNote}
              </p>
            )}
            {aiSearchError && (
              <p className="rounded-xl bg-[#FDF0EC] px-3 py-2 text-xs text-[#9C4221]">{aiSearchError}</p>
            )}

            {/* Required filters: Person, Year, City, Album + Generation, Status & Sort */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <select
                value={filterPerson}
                onChange={(e) => setFilterPerson(e.target.value)}
                className="rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">All People</option>
                {uniquePeople.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>

              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">All Years</option>
                {uniqueYears.map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>

              <select
                value={filterCity}
                onChange={(e) => setFilterCity(e.target.value)}
                className="rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">All Cities</option>
                {uniqueCities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                value={filterAlbumId}
                onChange={(e) => setFilterAlbumId(e.target.value)}
                className="rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">All Albums</option>
                {allAlbums.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>

              <select
                value={filterIssue}
                onChange={(e) => setFilterIssue(e.target.value)}
                className="rounded-xl border border-beige-border bg-ivory px-3 py-2 text-xs text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="">Any Status</option>
                <option value="favorites">Favourites</option>
                <option value="recent">Last 30 Days ({recentUploadsCount})</option>
                <option value="missing">Missing Info ({missingInfoCount})</option>
                <option value="duplicates">Duplicates ({duplicateIds.size})</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort photographs"
                className="rounded-xl border border-lavender-border bg-lavender-soft/60 px-3 py-2 text-xs font-medium text-plum-ink focus:border-lavender focus:outline-none"
              >
                <option value="newest">Sort: Newest</option>
                <option value="oldest">Sort: Oldest</option>
                <option value="favorites">Sort: Favourites</option>
              </select>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-1 text-xs text-taupe">
                <span>
                  Showing {filteredPhotos.length} of {allPhotos.length} photographs
                </span>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 font-medium text-lavender hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear filters
                </button>
              </div>
            )}
          </div>

          {filteredPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-beige-border bg-warm-white px-6 py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-lavender-soft text-lavender">
                <ImagePlus className="h-6 w-6" />
              </div>
              <h3 className="font-serif text-xl font-semibold text-plum-ink">
                {allPhotos.length === 0
                  ? 'Start your Family Photo Gallery'
                  : 'No matching photographs'}
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-taupe">
                {allPhotos.length === 0
                  ? 'Upload single or multiple family photographs, organize them into albums, tag relatives, and preserve the stories behind every frame.'
                  : 'Try adjusting your search or clearing the active filters.'}
              </p>
              {allPhotos.length === 0 ? (
                <button
                  type="button"
                  onClick={() => openUploader('photo')}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-lavender px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-lavender-hover"
                >
                  <ImagePlus className="h-4 w-4" />
                  Upload First Photograph
                </button>
              ) : (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 rounded-xl border border-beige-border bg-ivory px-4 py-2 text-xs font-medium text-plum-ink hover:bg-beige"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-3">{filteredPhotos.map(renderMediaCard)}</div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPhotos.map(renderMediaCard)}
            </div>
          )}
        </div>
      )}

      {/* ALBUMS TAB */}
      {activeTab === 'albums' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-taupe">
              Curate family memories into albums—add or remove photographs anytime.
            </p>
            <button
              type="button"
              onClick={() => setAlbumModalState({ open: true, album: null })}
              className="inline-flex items-center gap-2 rounded-xl bg-lavender px-4 py-2 text-xs font-medium text-white hover:bg-lavender-hover"
            >
              <FolderPlus className="h-4 w-4" />
              Create Album
            </button>
          </div>

          {/* Preset suggestions */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-beige-border bg-warm-white p-3.5">
            <span className="text-xs font-medium text-chestnut">Quick albums:</span>
            {ALBUM_PRESETS.filter(
              (preset) => !allAlbums.some((a) => a.name.toLowerCase() === preset.name.toLowerCase())
            ).map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => handleQuickPresetAlbum(preset)}
                className="rounded-full border border-lavender-border bg-lavender-soft px-3 py-1 text-[11px] font-medium text-lavender transition hover:bg-lavender hover:text-white"
              >
                + {preset.name}
              </button>
            ))}
          </div>

          {allAlbums.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-beige-border bg-warm-white px-6 py-16 text-center">
              <FolderOpen className="mb-3 h-9 w-9 text-lavender" />
              <h3 className="font-serif text-xl font-semibold text-plum-ink">No albums yet</h3>
              <p className="mt-1 text-sm text-taupe">
                Tap a quick album above or create your own for Childhood, Grandparents, Weddings, Festivals, or Family Trips.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {allAlbums.map((album) => {
                const items = allPhotos.filter((p) => photoBelongsToAlbum(p, album.id));
                const coverItem = items.find((p) => !isPdfFile(p) && !getCapsuleStatus(p).isLocked);
                const coverSrc = album.coverUrl || coverItem?.restoredImageUrl || coverItem?.imageUrl;
                const count = Math.max(items.length, album.photoCount || album.itemCount || 0);
                return (
                  <article
                    key={album.id}
                    onClick={() => {
                      setFilterAlbumId(album.id);
                      setActiveTab('all');
                    }}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-beige-border bg-warm-white shadow-[0_2px_12px_-6px_rgba(43,31,22,0.08)] transition hover:border-lavender-border"
                  >
                    <div className="relative aspect-[16/10] bg-beige">
                      {coverSrc ? (
                        <img
                          src={coverSrc}
                          alt={album.name}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-lavender/50">
                          <FolderOpen className="h-10 w-10" />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAlbumModalState({ open: true, album });
                        }}
                        className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-warm-white/95 px-2.5 py-1.5 text-[11px] font-medium text-plum-ink shadow-sm transition hover:bg-lavender-soft"
                        aria-label={`Manage ${album.name}`}
                      >
                        <Edit3 className="h-3 w-3 text-lavender" />
                        Manage
                      </button>
                    </div>
                    <div className="p-4">
                      <h3 className="font-serif text-lg font-semibold text-plum-ink">
                        {album.name}
                      </h3>
                      {album.description && (
                        <p className="mt-1 line-clamp-1 text-xs text-taupe">{album.description}</p>
                      )}
                      <p className="mt-2 text-[11px] font-medium text-lavender">
                        {count} photograph{count === 1 ? '' : 's'}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* GENERATIONS TAB */}
      {activeTab === 'generations' && (
        <div className="space-y-8">
          {GENERATIONS.map((gen) => {
            const genItems = allPhotos.filter((p) => normalizePhotoGeneration(p) === gen.value);
            return (
              <section key={gen.value} className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2 border-b border-beige-border pb-2">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-plum-ink">{gen.label}</h2>
                    <p className="text-xs text-taupe">{gen.subtitle}</p>
                  </div>
                  <span className="text-xs font-medium text-lavender">
                    {genItems.length} item{genItems.length === 1 ? '' : 's'}
                  </span>
                </div>
                {genItems.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-beige-border bg-warm-white px-4 py-6 text-xs text-taupe">
                    No photographs tagged under {gen.label} yet.
                  </p>
                ) : (
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {genItems.map(renderMediaCard)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* DOCUMENT STUDIO TAB */}
      {activeTab === 'documents' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-2xl border border-beige-border bg-warm-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-xl font-semibold text-plum-ink">
                Document Memory Studio
              </h2>
              <p className="mt-1 text-sm text-taupe">
                Upload PDFs, handwritten letters, or old certificates. Extract text automatically, translate it, and link directly to your family photographs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openUploader('document')}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-chestnut px-5 py-2.5 text-sm font-medium text-white hover:bg-chestnut-hover"
            >
              <FileText className="h-4 w-4" />
              Upload Document
            </button>
          </div>
          {documentItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-beige-border bg-warm-white px-6 py-16 text-center">
              <FileText className="mb-3 h-9 w-9 text-sienna" />
              <h3 className="font-serif text-xl font-semibold text-plum-ink">No family documents yet</h3>
              <p className="mt-1 max-w-md text-sm text-taupe">
                Scan an old recipe card, postcard, or heirloom letter to extract and translate its text.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {documentItems.map(renderMediaCard)}
            </div>
          )}
        </div>
      )}

      {/* ON THIS DAY TAB */}
      {activeTab === 'on-this-day' && (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-lavender-border bg-lavender-soft/45 p-5">
            <CalendarHeart className="mt-0.5 h-5 w-5 shrink-0 text-lavender" />
            <div>
              <h2 className="font-serif text-xl font-semibold text-plum-ink">
                On This Day ·{' '}
                {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}
              </h2>
              <p className="mt-1 text-sm text-taupe">
                Family photographs captured on this exact day in previous years.
              </p>
            </div>
          </div>
          {onThisDayPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-beige-border bg-warm-white px-6 py-16 text-center">
              <Clock className="mb-3 h-9 w-9 text-lavender" />
              <h3 className="font-serif text-xl font-semibold text-plum-ink">
                No memories for today&apos;s date yet
              </h3>
              <p className="mt-1 max-w-md text-sm text-taupe">
                Include the complete event date when uploading so future anniversaries appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {onThisDayPhotos.map((photo) => (
                <div key={photo.id} className="space-y-1.5">
                  <p className="text-xs font-semibold text-lavender">
                    {photo.yearsAgo} year{photo.yearsAgo === 1 ? '' : 's'} ago
                  </p>
                  {renderMediaCard(photo)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TIME CAPSULES TAB */}
      {activeTab === 'capsules' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-2xl border border-beige-border bg-warm-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-xl font-semibold text-plum-ink">Future Time Capsules</h2>
              <p className="mt-1 text-sm text-taupe">
                Seal a photograph and personal note for future milestones—revealed on the opening date.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openUploader('photo')}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-lavender px-5 py-2.5 text-sm font-medium text-white hover:bg-lavender-hover"
            >
              <Lock className="h-4 w-4" />
              Create Capsule
            </button>
          </div>
          {capsuleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-beige-border bg-warm-white px-6 py-16 text-center">
              <Lock className="mb-3 h-9 w-9 text-lavender" />
              <h3 className="font-serif text-xl font-semibold text-plum-ink">No time capsules sealed yet</h3>
              <p className="mt-1 max-w-md text-sm text-taupe">
                Enable &ldquo;Seal as a Future Time Capsule&rdquo; during upload to lock a photograph until a future date.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {capsuleItems.map(renderMediaCard)}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {uploadOpen && (
        <GalleryUploadModal
          initialMode={uploadMode}
          members={members}
          albums={allAlbums}
          memories={memories}
          existingPhotos={allPhotos}
          onClose={() => setUploadOpen(false)}
          onSave={handleSaveUploaded}
          onShowToast={onShowToast}
        />
      )}

      {albumModalState.open && (
        <AlbumManagerModal
          album={albumModalState.album}
          photos={allPhotos}
          onClose={() => setAlbumModalState({ open: false, album: null })}
          onSaveAlbum={handleSaveAlbum}
          onDeleteAlbum={handleDeleteAlbumClick}
        />
      )}

      {selectedPhoto && (
        <PhotoLightbox
          photo={selectedPhoto}
          albums={allAlbums}
          members={members}
          relationships={relationships}
          memories={memories}
          isDuplicate={duplicateIds.has(selectedPhoto.id)}
          onClose={() => setSelectedPhotoId(null)}
          onToggleFavorite={handleToggleFav}
          onUpdatePhoto={handleUpdateItem}
          onDeletePhoto={handleDeleteItem}
          onTogglePhotoAlbum={handleTogglePhotoAlbum}
          onOpenRestore={(photo) => {
            setSelectedPhotoId(null);
            setRestorePhoto(photo);
          }}
          onConvertToMemory={handleConvertToMemory}
          onShowToast={onShowToast}
        />
      )}

      {restorePhoto && (
        <PhotoRestoreModal
          photo={restorePhoto}
          onClose={() => setRestorePhoto(null)}
          onSaveRestored={(id, restoredUrl) => handleUpdateItem(id, { restoredImageUrl: restoredUrl })}
          onShowToast={onShowToast}
        />
      )}
    </div>
  );
}
