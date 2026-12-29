// Shared helpers and collection rules for the Family Memory Intelligence Hub.

export const MEMORY_COLLECTIONS = [
  {
    id: 'grandparents',
    label: 'Grandparents',
    description: 'Wisdom, early life, and voices from the eldest generation',
  },
  {
    id: 'parents',
    label: 'Parents',
    description: 'Stories of home, work, journeys, and raising the family',
  },
  {
    id: 'childhood',
    label: 'Childhood',
    description: 'School days, summer holidays, games, and carefree afternoons',
  },
  {
    id: 'weddings',
    label: 'Weddings',
    description: 'Proposals, ceremonies, music, and joyous celebrations',
  },
  {
    id: 'traditions',
    label: 'Traditions',
    description: 'Festivals, rituals, heirloom recipes, and family customs',
  },
  {
    id: 'milestones',
    label: 'Family Milestones',
    description: 'Graduations, new homes, anniversaries, and proud achievements',
  },
];

export const LIBRARY_GENERATIONS = [
  'Grandparents',
  'Parents',
  'Current Generation',
  'Grandchildren',
];

export function getTranscriptText(memory) {
  const raw = memory?.transcript;
  if (!raw) return '';
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) {
    return raw
      .map((line) => (typeof line === 'string' ? line : line?.text || ''))
      .filter(Boolean)
      .join('\n')
      .trim();
  }
  return '';
}

export function getMemoryFullText(memory) {
  if (!memory) return '';
  const storyText = Array.isArray(memory.story)
    ? memory.story.join('\n\n')
    : String(memory.story || '');
  const transcriptText = getTranscriptText(memory);
  return [storyText, transcriptText, memory.aiSummary || memory.description || '']
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

export function inferMemoryGeneration(memory, members = []) {
  const direct = String(memory?.generation || '').trim().toLowerCase();
  const rel = String(memory?.relation || '').trim().toLowerCase();
  const matchedMember = members.find((m) => m.name === memory?.memberName);
  const memberGen = String(matchedMember?.generation || '').trim().toLowerCase();
  const memberRel = String(matchedMember?.relation || '').trim().toLowerCase();
  const combined = `${direct} ${memberGen} ${rel} ${memberRel}`;

  if (
    combined.includes('grandparent') ||
    combined.includes('dadi') ||
    combined.includes('dada') ||
    combined.includes('nani') ||
    combined.includes('nana')
  ) {
    return 'Grandparents';
  }
  if (
    combined.includes('grandchild') ||
    combined.includes('grandson') ||
    combined.includes('granddaughter')
  ) {
    return 'Grandchildren';
  }
  if (
    combined.includes('parent') ||
    combined.includes('mother') ||
    combined.includes('father') ||
    combined.includes('maa') ||
    combined.includes('papa') ||
    combined.includes('uncle') ||
    combined.includes('aunt') ||
    combined.includes('chacha') ||
    combined.includes('bua') ||
    combined.includes('mama') ||
    combined.includes('mausi')
  ) {
    return 'Parents';
  }
  if (direct || memberGen || rel || memberRel) {
    return 'Current Generation';
  }
  return '';
}

export function matchesCollection(memory, collectionId, members = []) {
  if (!memory || !collectionId) return false;
  const gen = inferMemoryGeneration(memory, members);
  const text = [
    memory.title,
    memory.category,
    memory.aiCategory,
    memory.description,
    memory.aiSummary,
    ...(memory.tags || []),
    getMemoryFullText(memory),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (collectionId === 'grandparents') return gen === 'Grandparents';
  if (collectionId === 'parents') return gen === 'Parents';
  if (collectionId === 'childhood') {
    return (
      memory.category === 'Childhood' ||
      text.includes('childhood') ||
      text.includes('school') ||
      text.includes('bachpan')
    );
  }
  if (collectionId === 'weddings') {
    return (
      text.includes('wedding') ||
      text.includes('marriage') ||
      text.includes('shaadi') ||
      text.includes('bride') ||
      text.includes('groom')
    );
  }
  if (collectionId === 'traditions') {
    return (
      memory.category === 'Traditions' ||
      memory.category === 'Recipes' ||
      text.includes('festival') ||
      text.includes('diwali') ||
      text.includes('holi') ||
      text.includes('eid') ||
      text.includes('recipe') ||
      text.includes('tradition')
    );
  }
  if (collectionId === 'milestones') {
    return (
      memory.category === 'Milestones' ||
      text.includes('graduation') ||
      text.includes('milestone') ||
      text.includes('anniversary') ||
      text.includes('new home') ||
      text.includes('award')
    );
  }
  return false;
}

export function findRelatedMemories(memory, allMemories = [], limit = 3) {
  if (!memory) return [];
  const baseTags = new Set((memory.tags || []).map((t) => t.toLowerCase()));
  return allMemories
    .filter((m) => m.id !== memory.id)
    .map((candidate) => {
      let score = 0;
      if (candidate.memberName && candidate.memberName === memory.memberName) score += 3;
      if (candidate.category && candidate.category === memory.category) score += 2;
      if (candidate.location && candidate.location === memory.location) score += 2;
      if (candidate.year && memory.year && Math.abs(Number(candidate.year) - Number(memory.year)) <= 5) {
        score += 1;
      }
      for (const tag of candidate.tags || []) {
        if (baseTags.has(String(tag).toLowerCase())) score += 2;
      }
      return { memory: candidate, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.memory);
}

export function buildMemoryCatalogPayload(memories = [], limit = 20) {
  return memories.slice(0, limit).map((m) => ({
    title: m.title || 'Untitled memory',
    member_name: m.memberName || '',
    year: String(m.year || ''),
    location: m.location || '',
    text: getMemoryFullText(m).slice(0, 1200),
  }));
}

export function formatRelativeDate(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
