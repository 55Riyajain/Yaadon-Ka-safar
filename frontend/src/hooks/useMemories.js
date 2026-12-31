import { useEffect, useState } from 'react';
import { INITIAL_MEMORIES } from '../data/memories';
import {
  INITIAL_FAMILY_MEMBERS,
  INITIAL_SPACES,
  INITIAL_USER,
  TEST_ACCOUNT,
} from '../data/familyMembers';
import { buildTestAccountSeed } from '../data/testAccountDemoData';

const TEST_EMAIL = TEST_ACCOUNT.email.toLowerCase();

const PUBLIC_TEST_ACCOUNT = {
  name: TEST_ACCOUNT.name,
  email: TEST_ACCOUNT.email,
  relation: TEST_ACCOUNT.relation,
  language: TEST_ACCOUNT.language,
  location: TEST_ACCOUNT.location,
  bio: TEST_ACCOUNT.bio,
  isTestAccount: true,
};

const AUTH_STORAGE_KEY = 'yaadon_ka_safar_auth_v3';
const WORKSPACE_PREFIX = 'yaadon_ka_safar_ws_v3:';
const LEGACY_STORAGE_KEY = 'yaadon_ka_safar_v2';

export function normalizeEmail(email) {
  return (email || '').trim().toLowerCase();
}

export function isTestAccountEmail(email) {
  return normalizeEmail(email) === TEST_EMAIL;
}

function workspaceKeyFor(email) {
  return `${WORKSPACE_PREFIX}${normalizeEmail(email)}`;
}

function emptyWorkspace(userOverride = INITIAL_USER) {
  return {
    memories: INITIAL_MEMORIES,
    photos: [],
    albums: [],
    members: INITIAL_FAMILY_MEMBERS,
    relationships: [],
    reminders: [],
    memoryBooks: [],
    spaces: INITIAL_SPACES,
    activeSpaceId: '',
    user: userOverride,
  };
}

function stripDemoItems(raw) {
  const DEMO_MEMBER_IDS = new Set([
    'mem-harishchandra',
    'mem-kamla',
    'mem-mohanlal',
    'mem-shanti',
    'mem-rajesh',
    'mem-sunita',
    'mem-vikram',
    'mem-meera',
    'mem-riya',
    'mem-arjun',
    'mem-ananya',
    'mem-aarav',
  ]);
  const isDemoId = (id) => typeof id === 'string' && id.startsWith('demo-');

  const spaces = Array.isArray(raw?.spaces)
    ? raw.spaces.filter((s) => s?.id !== 'space-jain-family')
    : [];
  const activeSpaceId = spaces.some((s) => s.id === raw?.activeSpaceId)
    ? raw.activeSpaceId
    : spaces[0]?.id || '';

  return {
    memories: Array.isArray(raw?.memories)
      ? raw.memories.filter((m) => !isDemoId(m?.id))
      : [],
    photos: Array.isArray(raw?.photos)
      ? raw.photos.filter((p) => !isDemoId(p?.id))
      : [],
    albums: Array.isArray(raw?.albums)
      ? raw.albums.filter((a) => !isDemoId(a?.id) && a?.id !== 'album-jaipur-diwali' && a?.id !== 'album-weddings-archive' && a?.id !== 'album-everyday-moments')
      : [],
    members: Array.isArray(raw?.members)
      ? raw.members.filter((m) => !DEMO_MEMBER_IDS.has(m?.id))
      : [],
    relationships: Array.isArray(raw?.relationships)
      ? raw.relationships.filter((r) => !isDemoId(r?.id) && !DEMO_MEMBER_IDS.has(r?.fromMemberId) && !DEMO_MEMBER_IDS.has(r?.toMemberId))
      : [],
    reminders: Array.isArray(raw?.reminders)
      ? raw.reminders.filter((r) => !isDemoId(r?.id))
      : [],
    memoryBooks: Array.isArray(raw?.memoryBooks)
      ? raw.memoryBooks.filter((b) => !isDemoId(b?.id))
      : [],
    spaces,
    activeSpaceId,
    user: raw?.user && !isTestAccountEmail(raw.user.email)
      ? { ...INITIAL_USER, ...raw.user, isTestAccount: false }
      : INITIAL_USER,
  };
}

function ensureTestAccount(list) {
  const safe = Array.isArray(list)
    ? list.filter((a) => {
        const email = normalizeEmail(a?.email);
        if (!email || email === 'test@yaadonkasafar.app') return false;
        if (a?.isTestAccount && email === 'jriya5554@gmail.com') return false;
        return true;
      })
    : [];
  const exists = safe.some((a) => normalizeEmail(a?.email) === TEST_EMAIL);
  return exists ? safe : [...safe, PUBLIC_TEST_ACCOUNT];
}

function readJson(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function readWorkspace(email) {
  const norm = normalizeEmail(email);
  if (!norm) return null;
  const saved = readJson(workspaceKeyFor(norm));
  if (!saved) return null;
  return isTestAccountEmail(norm) ? saved : stripDemoItems(saved);
}

function writeWorkspace(email, data) {
  const norm = normalizeEmail(email);
  if (!norm) return;
  writeJson(workspaceKeyFor(norm), data);
}

function loadInitialSession() {
  const auth = readJson(AUTH_STORAGE_KEY);
  if (auth) {
    const activeEmail = normalizeEmail(auth.activeEmail);
    const isAuth = Boolean(auth.isAuthenticated && activeEmail);
    const accounts = ensureTestAccount(auth.accounts);
    if (!isAuth) {
      return { accounts, activeEmail: '', isAuthenticated: false, workspace: emptyWorkspace() };
    }
    if (isTestAccountEmail(activeEmail)) {
      const ws = readWorkspace(activeEmail);
      const hasData = ws && ((ws.memories?.length || 0) > 0 || (ws.members?.length || 0) > 0 || (ws.photos?.length || 0) > 0);
      return {
        accounts,
        activeEmail,
        isAuthenticated: true,
        workspace: hasData ? ws : buildTestAccountSeed(),
      };
    }
    return {
      accounts,
      activeEmail,
      isAuthenticated: true,
      workspace: readWorkspace(activeEmail) || emptyWorkspace({ ...INITIAL_USER, email: activeEmail }),
    };
  }

  // One-time safe migration from legacy single-bucket storage (never leaks demo data to real users)
  const legacy = readJson(LEGACY_STORAGE_KEY);
  if (legacy) {
    const accounts = ensureTestAccount(legacy.accounts);
    const legacyEmail = normalizeEmail(legacy.user?.email);
    const isAuth = Boolean(legacy.isAuthenticated && legacyEmail);
    if (isAuth && isTestAccountEmail(legacyEmail)) {
      const seed = buildTestAccountSeed();
      writeWorkspace(legacyEmail, seed);
      writeJson(AUTH_STORAGE_KEY, { accounts, activeEmail: legacyEmail, isAuthenticated: true });
      return { accounts, activeEmail: legacyEmail, isAuthenticated: true, workspace: seed };
    }
    if (isAuth && legacyEmail) {
      const cleaned = stripDemoItems(legacy);
      writeWorkspace(legacyEmail, cleaned);
      writeJson(AUTH_STORAGE_KEY, { accounts, activeEmail: legacyEmail, isAuthenticated: true });
      return { accounts, activeEmail: legacyEmail, isAuthenticated: true, workspace: cleaned };
    }
    writeJson(AUTH_STORAGE_KEY, { accounts, activeEmail: '', isAuthenticated: false });
    return { accounts, activeEmail: '', isAuthenticated: false, workspace: emptyWorkspace() };
  }

  return {
    accounts: [PUBLIC_TEST_ACCOUNT],
    activeEmail: '',
    isAuthenticated: false,
    workspace: emptyWorkspace(),
  };
}

export function useMemories() {
  const [initial] = useState(() => loadInitialSession());

  const [memories, setMemories] = useState(initial.workspace.memories || []);
  const [photos, setPhotos] = useState(initial.workspace.photos || []);
  const [albums, setAlbums] = useState(initial.workspace.albums || []);
  const [members, setMembers] = useState(initial.workspace.members || []);
  const [relationships, setRelationships] = useState(initial.workspace.relationships || []);
  const [reminders, setReminders] = useState(initial.workspace.reminders || []);
  const [memoryBooks, setMemoryBooks] = useState(initial.workspace.memoryBooks || []);
  const [spaces, setSpaces] = useState(initial.workspace.spaces || []);
  const [activeSpaceId, setActiveSpaceId] = useState(initial.workspace.activeSpaceId || '');
  const [user, setUser] = useState(initial.workspace.user || INITIAL_USER);
  const [accounts, setAccounts] = useState(initial.accounts);
  const [activeEmail, setActiveEmail] = useState(initial.activeEmail);
  const [isAuthenticated, setIsAuthenticated] = useState(initial.isAuthenticated);
  const [toast, setToast] = useState('');

  const isTestAccount = isAuthenticated && isTestAccountEmail(activeEmail);

  const applyWorkspace = (ws) => {
    setMemories(Array.isArray(ws?.memories) ? ws.memories : []);
    setPhotos(Array.isArray(ws?.photos) ? ws.photos : []);
    setAlbums(Array.isArray(ws?.albums) ? ws.albums : []);
    setMembers(Array.isArray(ws?.members) ? ws.members : []);
    setRelationships(Array.isArray(ws?.relationships) ? ws.relationships : []);
    setReminders(Array.isArray(ws?.reminders) ? ws.reminders : []);
    setMemoryBooks(Array.isArray(ws?.memoryBooks) ? ws.memoryBooks : []);
    setSpaces(Array.isArray(ws?.spaces) ? ws.spaces : []);
    setActiveSpaceId(ws?.activeSpaceId || '');
    setUser(ws?.user || INITIAL_USER);
  };

  // Persist session metadata
  useEffect(() => {
    writeJson(AUTH_STORAGE_KEY, {
      accounts,
      activeEmail,
      isAuthenticated,
    });
  }, [accounts, activeEmail, isAuthenticated]);

  // Persist current account's workspace strictly under its own key (only when user matches activeEmail)
  useEffect(() => {
    const normActive = normalizeEmail(activeEmail);
    const normUser = normalizeEmail(user?.email);
    if (!isAuthenticated || !normActive || normUser !== normActive) return;

    writeWorkspace(normActive, {
      memories,
      photos,
      albums,
      members,
      relationships,
      reminders,
      memoryBooks,
      spaces,
      activeSpaceId,
      user,
    });
  }, [
    isAuthenticated,
    activeEmail,
    memories,
    photos,
    albums,
    members,
    relationships,
    reminders,
    memoryBooks,
    spaces,
    activeSpaceId,
    user,
  ]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message) => setToast(message);

  const activeSpace = spaces.find((s) => s.id === activeSpaceId) || spaces[0] || null;

  const addMemory = (newMemory) => {
    const record = {
      ...newMemory,
      id: newMemory.id || `story-${Date.now()}`,
    };
    setMemories((prev) => [record, ...prev]);
    showToast('Memory saved to your library');
    return record;
  };

  const toggleFavorite = (id) => {
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, isFavorite: !m.isFavorite } : m))
    );
  };

  const toggleBookmark = (id) => {
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, isBookmarked: !m.isBookmarked } : m))
    );
  };

  const recordMemoryPlay = (id) => {
    const nowIso = new Date().toISOString();
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, lastPlayedAt: nowIso } : m))
    );
  };

  const updateMemory = (id, patch) => {
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m))
    );
  };

  const deleteMemory = (id) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    setMemoryBooks((prev) =>
      prev.map((b) => ({
        ...b,
        memoryIds: (b.memoryIds || []).filter((mid) => mid !== id),
      }))
    );
    showToast('Memory removed from library');
  };

  const addPhoto = (photoInput) => {
    const record = {
      ...photoInput,
      id: photoInput.id || `photo-${Date.now()}`,
      createdAt: photoInput.createdAt || new Date().toISOString(),
    };
    setPhotos((prev) => [record, ...prev]);
    showToast('Photograph added to your family gallery');
    return record;
  };

  const updatePhoto = (id, patch) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p))
    );
  };

  const togglePhotoFavorite = (id) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, isFavorite: !p.isFavorite } : p))
    );
  };

  const deletePhoto = (id) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    setMemoryBooks((prev) =>
      prev.map((b) => ({
        ...b,
        photoIds: (b.photoIds || []).filter((pid) => pid !== id),
      }))
    );
    showToast('Photograph removed from gallery');
  };

  const addAlbum = (albumInput) => {
    const cleanName = (albumInput?.name || '').trim();
    if (!cleanName) return null;
    const record = {
      id: albumInput.id || `album-${Date.now()}`,
      name: cleanName,
      description: (albumInput.description || '').trim(),
      createdAt: albumInput.createdAt || new Date().toISOString(),
    };
    setAlbums((prev) => [record, ...prev]);
    showToast(`Created album "${record.name}"`);
    return record;
  };

  const deleteAlbum = (id) => {
    setAlbums((prev) => prev.filter((a) => a.id !== id));
    setPhotos((prev) =>
      prev.map((p) => (p.albumId === id ? { ...p, albumId: '' } : p))
    );
    showToast('Album removed');
  };

  const addMember = (memberInput) => {
    const palette = ['#D8BFA8', '#C8A586', '#BFA992', '#D4B6A1', '#A8B19A'];
    const initials = (memberInput.name || 'FM')
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
    const record = {
      ...memberInput,
      id: memberInput.id || `mem-${Date.now()}`,
      joinedDate: 'Just now',
      initials,
      avatarBg: palette[members.length % palette.length],
    };
    setMembers((prev) => [...prev, record]);
    showToast(`Added ${record.name} to your family tree`);
    return record;
  };

  const updateMember = (id, patch) => {
    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const next = { ...m, ...(typeof patch === 'function' ? patch(m) : patch) };
        if (patch?.name) {
          next.initials = next.name
            .split(' ')
            .filter(Boolean)
            .map((part) => part[0])
            .slice(0, 2)
            .join('')
            .toUpperCase();
        }
        return next;
      })
    );
    showToast('Family member updated');
  };

  const deleteMember = (id) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setRelationships((prev) =>
      prev.filter((r) => r.fromMemberId !== id && r.toMemberId !== id)
    );
    showToast('Member removed from family tree');
  };

  const addRelationship = ({ fromMemberId, toMemberId, type }) => {
    if (!fromMemberId || !toMemberId || fromMemberId === toMemberId) return null;
    const exists = relationships.some(
      (r) =>
        (r.fromMemberId === fromMemberId && r.toMemberId === toMemberId && r.type === type) ||
        ((type === 'spouse' || type === 'sibling') &&
          r.fromMemberId === toMemberId &&
          r.toMemberId === fromMemberId &&
          r.type === type)
    );
    if (exists) return null;
    const record = {
      id: `rel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fromMemberId,
      toMemberId,
      type, // parent | child | spouse | sibling
    };
    setRelationships((prev) => [...prev, record]);
    showToast('Family connection saved');
    return record;
  };

  const removeRelationship = (id) => {
    setRelationships((prev) => prev.filter((r) => r.id !== id));
    showToast('Connection removed');
  };

  const addReminder = (reminderInput) => {
    const record = {
      ...reminderInput,
      id: reminderInput.id || `rem-${Date.now()}`,
      isCompleted: Boolean(reminderInput.isCompleted),
      createdAt: new Date().toISOString(),
    };
    setReminders((prev) => [record, ...prev]);
    showToast('Family reminder saved');
    return record;
  };

  const updateReminder = (id, patch) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r))
    );
  };

  const toggleReminderDone = (id) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isCompleted: !r.isCompleted } : r))
    );
  };

  const deleteReminder = (id) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
    showToast('Reminder removed');
  };

  const createMemoryBook = (bookInput) => {
    const record = {
      id: bookInput.id || `book-${Date.now()}`,
      title: bookInput.title || 'Our Family Keepsake Book',
      subtitle: bookInput.subtitle || '',
      coverNote: bookInput.coverNote || '',
      memoryIds: Array.isArray(bookInput.memoryIds) ? bookInput.memoryIds : [],
      photoIds: Array.isArray(bookInput.photoIds) ? bookInput.photoIds : [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setMemoryBooks((prev) => [record, ...prev]);
    showToast(`Created "${record.title}"`);
    return record;
  };

  const updateMemoryBook = (id, patch) => {
    setMemoryBooks((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              ...(typeof patch === 'function' ? patch(b) : patch),
              updatedAt: new Date().toISOString(),
            }
          : b
      )
    );
  };

  const deleteMemoryBook = (id) => {
    setMemoryBooks((prev) => prev.filter((b) => b.id !== id));
    showToast('Memory book deleted');
  };

  const toggleMemoryInBook = (bookId, memoryId) => {
    setMemoryBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const current = b.memoryIds || [];
        const next = current.includes(memoryId)
          ? current.filter((id) => id !== memoryId)
          : [...current, memoryId];
        return { ...b, memoryIds: next, updatedAt: new Date().toISOString() };
      })
    );
  };

  const togglePhotoInBook = (bookId, photoId) => {
    setMemoryBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const current = b.photoIds || [];
        const next = current.includes(photoId)
          ? current.filter((id) => id !== photoId)
          : [...current, photoId];
        return { ...b, photoIds: next, updatedAt: new Date().toISOString() };
      })
    );
  };

  const createSpace = (spaceInput) => {
    const record = {
      ...spaceInput,
      id: spaceInput.id || `space-${Date.now()}`,
    };
    setSpaces((prev) => [record, ...prev.filter((space) => space.id !== record.id)]);
    setActiveSpaceId(record.id);
    showToast(`Created "${record.name}"`);
    return record;
  };

  const updateSpace = (updatedSpace) => {
    setSpaces((prev) =>
      prev.map((s) => (s.id === updatedSpace.id ? updatedSpace : s))
    );
    showToast('Family space settings updated');
  };

  const registerAccount = (profileInput) => {
    const normalizedEmail = normalizeEmail(profileInput.email);
    if (!normalizedEmail) return null;
    const record = {
      name: (profileInput.name || '').trim(),
      email: normalizedEmail,
      relation: profileInput.relation || '',
      language: profileInput.language || 'English',
      location: profileInput.location || '',
      isTestAccount: isTestAccountEmail(normalizedEmail),
    };
    setAccounts((prev) => {
      const others = prev.filter((a) => normalizeEmail(a.email) !== normalizedEmail);
      return [record, ...others];
    });
    return record;
  };

  const findAccountByEmail = (email) => {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return null;
    return accounts.find((a) => normalizeEmail(a.email) === normalizedEmail) || null;
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
    showToast('Profile saved');
  };

  // Switch cleanly into an account's isolated workspace (never shares demo data with real accounts)
  const switchToAccount = (nextUserInput) => {
    const normCurrent = normalizeEmail(activeEmail);
    if (isAuthenticated && normCurrent && normalizeEmail(user?.email) === normCurrent) {
      writeWorkspace(normCurrent, {
        memories,
        photos,
        albums,
        members,
        relationships,
        reminders,
        memoryBooks,
        spaces,
        activeSpaceId,
        user,
      });
    }

    const normTarget = normalizeEmail(nextUserInput?.email);
    if (!normTarget) return;

    if (isTestAccountEmail(normTarget)) {
      const existing = readWorkspace(normTarget);
      const hasData =
        existing &&
        ((existing.memories?.length || 0) > 0 ||
          (existing.members?.length || 0) > 0 ||
          (existing.photos?.length || 0) > 0);
      const nextWs = hasData ? existing : buildTestAccountSeed();
      writeWorkspace(normTarget, nextWs);
      applyWorkspace(nextWs);
      setActiveEmail(normTarget);
      setAccounts((prev) => ensureTestAccount(prev));
      setIsAuthenticated(true);
      return;
    }

    const savedWs = readWorkspace(normTarget);
    const mergedUser = {
      ...INITIAL_USER,
      ...(savedWs?.user || {}),
      ...nextUserInput,
      email: normTarget,
      isTestAccount: false,
    };
    const nextWs = savedWs
      ? { ...savedWs, user: mergedUser }
      : emptyWorkspace(mergedUser);
    writeWorkspace(normTarget, nextWs);
    applyWorkspace(nextWs);
    setActiveEmail(normTarget);
    setIsAuthenticated(true);
  };

  const signOut = () => {
    const normCurrent = normalizeEmail(activeEmail);
    if (isAuthenticated && normCurrent && normalizeEmail(user?.email) === normCurrent) {
      writeWorkspace(normCurrent, {
        memories,
        photos,
        albums,
        members,
        relationships,
        reminders,
        memoryBooks,
        spaces,
        activeSpaceId,
        user,
      });
    }
    setIsAuthenticated(false);
    setActiveEmail('');
    applyWorkspace(emptyWorkspace());
    showToast('Signed out of your family space');
  };

  // Strictly scoped to the Test Account — never writes demo data into any real account
  const loadTestAccountDemoData = ({ showMessage = true } = {}) => {
    const seed = buildTestAccountSeed();
    writeWorkspace(TEST_EMAIL, seed);
    applyWorkspace(seed);
    setActiveEmail(TEST_EMAIL);
    setAccounts((prev) => ensureTestAccount(prev));
    setIsAuthenticated(true);
    if (showMessage) {
      showToast('Loaded full demo data across all features');
    }
  };

  const clearAllData = () => {
    const normCurrent = normalizeEmail(activeEmail);
    if (normCurrent) {
      try {
        window.localStorage.removeItem(workspaceKeyFor(normCurrent));
        window.localStorage.removeItem(`yks_timeline_events_v2:${normCurrent}`);
      } catch {
        // Ignore
      }
    }
    applyWorkspace(emptyWorkspace());
    setActiveEmail('');
    setIsAuthenticated(false);
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      window.localStorage.removeItem('yaadon_ka_safar_jsx_v1');
      window.localStorage.removeItem('yaadon_remembered_email');
      window.localStorage.removeItem('yaadon_remembered_email_v2');
      window.localStorage.removeItem('yaadon_saved_members_v1');
      window.localStorage.removeItem('yaadon_saved_events_v1');
      window.localStorage.removeItem('yaadon_saved_qa_v1');
      window.localStorage.removeItem('yaadon_saved_books_v1');
      window.localStorage.removeItem('yaadon_saved_reminders_v1');
      window.localStorage.removeItem('yaadon_space_draft_v1');
    } catch {
      // Ignore
    }
    showToast('Local data cleared');
  };

  return {
    memories,
    photos,
    albums,
    members,
    relationships,
    reminders,
    memoryBooks,
    spaces,
    activeSpace,
    activeSpaceId,
    setActiveSpaceId,
    user,
    accounts,
    activeEmail,
    isAuthenticated,
    isTestAccount,
    setAuthenticated: setIsAuthenticated,
    switchToAccount,
    signOut,
    toast,
    showToast,
    addMemory,
    updateMemory,
    toggleFavorite,
    toggleBookmark,
    recordMemoryPlay,
    deleteMemory,
    addPhoto,
    updatePhoto,
    togglePhotoFavorite,
    deletePhoto,
    addAlbum,
    deleteAlbum,
    addMember,
    updateMember,
    deleteMember,
    addRelationship,
    removeRelationship,
    addReminder,
    updateReminder,
    toggleReminderDone,
    deleteReminder,
    createMemoryBook,
    updateMemoryBook,
    deleteMemoryBook,
    toggleMemoryInBook,
    togglePhotoInBook,
    createSpace,
    updateSpace,
    registerAccount,
    findAccountByEmail,
    updateUser,
    loadTestAccountDemoData,
    clearAllData,
  };
}
