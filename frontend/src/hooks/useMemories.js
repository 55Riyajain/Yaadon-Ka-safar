import { useEffect, useState } from 'react';
import { INITIAL_MEMORIES } from '../data/memories';
import {
  INITIAL_FAMILY_MEMBERS,
  INITIAL_SPACES,
  INITIAL_USER,
} from '../data/familyMembers';

// New key clears any previously cached demo data from browser storage
const STORAGE_KEY = 'yaadon_ka_safar_v2';

function readStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function useMemories() {
  const cached = readStorage();

  const [memories, setMemories] = useState(
    Array.isArray(cached?.memories) ? cached.memories : INITIAL_MEMORIES
  );
  const [members, setMembers] = useState(
    Array.isArray(cached?.members) ? cached.members : INITIAL_FAMILY_MEMBERS
  );
  const [spaces, setSpaces] = useState(
    Array.isArray(cached?.spaces) ? cached.spaces : INITIAL_SPACES
  );
  const [activeSpaceId, setActiveSpaceId] = useState(cached?.activeSpaceId || '');
  const [user, setUser] = useState(cached?.user || INITIAL_USER);
  const [toast, setToast] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ memories, members, spaces, activeSpaceId, user })
      );
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [memories, members, spaces, activeSpaceId, user]);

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

  const deleteMemory = (id) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    showToast('Memory removed from library');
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
    showToast(`Added ${record.name} to your family circle`);
    return record;
  };

  const createSpace = (spaceInput) => {
    const record = {
      ...spaceInput,
      id: spaceInput.id || `space-${Date.now()}`,
    };
    setSpaces((prev) => [record, ...prev]);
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

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
    showToast('Profile saved');
  };

  const clearAllData = () => {
    setMemories(INITIAL_MEMORIES);
    setMembers(INITIAL_FAMILY_MEMBERS);
    setSpaces(INITIAL_SPACES);
    setActiveSpaceId('');
    setUser(INITIAL_USER);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem('yaadon_ka_safar_jsx_v1');
    } catch {
      // Ignore
    }
    showToast('Local data cleared');
  };

  return {
    memories,
    members,
    spaces,
    activeSpace,
    activeSpaceId,
    setActiveSpaceId,
    user,
    toast,
    showToast,
    addMemory,
    toggleFavorite,
    deleteMemory,
    addMember,
    createSpace,
    updateSpace,
    updateUser,
    clearAllData,
  };
}
