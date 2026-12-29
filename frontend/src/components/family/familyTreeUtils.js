// Deterministic client-side helpers for Feature 04: Family Tree
// Keeps graph math (generations, cousins, relationship paths) strictly verified from saved edges.

const AVATAR_TONES = ['#F6E5D7', '#EED2BC', '#EBE2D4', '#E3D7C6', '#F3ECE1', '#E8D5CB'];

export const RELATIONSHIP_OPTIONS = [
  { value: 'parent', label: 'Is parent of', short: 'Parent of' },
  { value: 'child', label: 'Is child of', short: 'Child of' },
  { value: 'spouse', label: 'Is spouse of', short: 'Spouse of' },
  { value: 'sibling', label: 'Is sibling of', short: 'Sibling of' },
  { value: 'grandparent', label: 'Is grandparent of', short: 'Grandparent of' },
  { value: 'grandchild', label: 'Is grandchild of', short: 'Grandchild of' },
];

export const REVERSE_REL_LABEL = {
  parent: 'Child of',
  child: 'Parent of',
  spouse: 'Spouse of',
  sibling: 'Sibling of',
  grandparent: 'Grandchild of',
  grandchild: 'Grandparent of',
};

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getAvatarTone(seed = '') {
  let hash = 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function sanitizePhone(phone) {
  return String(phone || '').replace(/[^\d+]/g, '');
}

export function formatDateSafe(dateStr) {
  if (!dateStr) return '';
  try {
    const dt = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return String(dateStr);
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return String(dateStr);
  }
}

export function formatLifespan(member) {
  const birth = member.birthDate
    ? formatDateSafe(member.birthDate)
    : member.birthYear
      ? `b. ${member.birthYear}`
      : '';
  const death = member.deathDate ? formatDateSafe(member.deathDate) : '';
  if (birth && death) return `${birth} – ${death}`;
  if (birth) return member.birthDate ? `Born ${birth}` : birth;
  if (death) return `Passed ${death}`;
  return '';
}

function inferGenerationHint(member) {
  if (Number.isInteger(member.generationLevel) && member.generationLevel >= 1) {
    return member.generationLevel;
  }
  const text = `${member.generation || ''} ${member.relation || ''}`.toLowerCase();
  if (/great[\s-]*grand/.test(text)) return 1;
  if (/grand\s*(parent|mother|father)|nana|nani|dada|dadi|elder/.test(text)) return 2;
  if (/grand\s*(child|son|daughter)|great[\s-]*neph|great[\s-]*niece/.test(text)) return 5;
  if (/mother|father|mom|dad|parent|uncle|aunt|chacha|chachi|mama|mami|mausi|bua|fufa|tau|tai/.test(text)) return 3;
  if (/child|son\b|daughter|kid|niece|nephew/.test(text)) return 4;
  if (/younger|sibling|cousin|self|brother|sister|husband|wife|spouse/.test(text)) return 4;
  return 2;
}

function ancestryArc(edge) {
  const fromId = edge.fromMemberId;
  const toId = edge.toMemberId;
  const type = edge.type;
  if (type === 'parent') return [fromId, toId, 1];
  if (type === 'child') return [toId, fromId, 1];
  if (type === 'grandparent') return [fromId, toId, 2];
  if (type === 'grandchild') return [toId, fromId, 2];
  return null;
}

export function wouldCreateCycleLocal(relationships, fromMemberId, toMemberId, type, ignoreId = null) {
  const arc = ancestryArc({ fromMemberId, toMemberId, type });
  if (!arc) return false;
  const [ancestor, descendant] = arc;
  if (ancestor === descendant) return true;

  const adj = new Map();
  for (const edge of relationships) {
    if (ignoreId && edge.id === ignoreId) continue;
    const ex = ancestryArc(edge);
    if (!ex) continue;
    const [u, v] = ex;
    if (!adj.has(u)) adj.set(u, []);
    adj.get(u).push(v);
  }

  const visited = new Set();
  const queue = [descendant];
  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === ancestor) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    const nexts = adj.get(curr) || [];
    for (const nxt of nexts) {
      if (!visited.has(nxt)) queue.push(nxt);
    }
  }
  return false;
}

export function computeGenerationLevels(members = [], relationships = []) {
  const levels = {};
  if (members.length === 0) return levels;

  const ids = new Set(members.map((m) => m.id));
  for (const m of members) {
    levels[m.id] = inferGenerationHint(m);
  }

  const arcs = [];
  for (const e of relationships) {
    if (!ids.has(e.fromMemberId) || !ids.has(e.toMemberId)) continue;
    const arc = ancestryArc(e);
    if (arc) arcs.push(arc);
  }

  const maxPasses = Math.min(members.length + 2, 100);
  for (let i = 0; i < maxPasses; i += 1) {
    let changed = false;
    for (const [u, v, step] of arcs) {
      if (levels[v] < levels[u] + step) {
        levels[v] = levels[u] + step;
        changed = true;
      }
    }
    if (!changed) break;
  }

  const symEdges = relationships.filter(
    (e) =>
      (e.type === 'spouse' || e.type === 'sibling') &&
      ids.has(e.fromMemberId) &&
      ids.has(e.toMemberId)
  );
  for (let i = 0; i < 3; i += 1) {
    for (const e of symEdges) {
      const target = Math.max(levels[e.fromMemberId], levels[e.toMemberId]);
      levels[e.fromMemberId] = target;
      levels[e.toMemberId] = target;
    }
  }

  for (let i = 0; i < maxPasses; i += 1) {
    let changed = false;
    for (const [u, v, step] of arcs) {
      if (levels[v] < levels[u] + step) {
        levels[v] = levels[u] + step;
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Respect explicit user generation level override if provided
  for (const m of members) {
    if (Number.isInteger(m.generationLevel) && m.generationLevel >= 1) {
      levels[m.id] = m.generationLevel;
    }
  }

  const values = Object.values(levels);
  const minLvl = Math.min(...values);
  if (minLvl !== 1) {
    const shift = minLvl - 1;
    Object.keys(levels).forEach((k) => {
      levels[k] -= shift;
    });
  }
  return levels;
}

export function getGenerationMeta(displayIndex, totalGenerations) {
  if (totalGenerations >= 5) {
    const map = {
      1: {
        label: 'Generation 1 · Great-Grandparents',
        hint: 'Founding ancestors and family patriarchs & matriarchs',
      },
      2: {
        label: 'Generation 2 · Grandparents',
        hint: 'Nana, Nani, Dada, Dadi & grand-uncles/aunts',
      },
      3: {
        label: 'Generation 3 · Parents & Siblings',
        hint: 'Parents, uncles, aunts & their partners',
      },
      4: {
        label: 'Generation 4 · Children & Cousins',
        hint: 'You, siblings, spouses & cousins',
      },
      5: {
        label: 'Generation 5 · Grandchildren',
        hint: 'The next generation carrying every story forward',
      },
    };
    return (
      map[displayIndex] || {
        label: `Generation ${displayIndex} · Descendants`,
        hint: `Extended generation tier ${displayIndex} in your family tree`,
      }
    );
  }

  const shortMap = {
    1: {
      label: 'Generation 1 · Grandparents & Elders',
      hint: 'Roots of the family — Dada, Dadi, Nana, Nani & Elders',
    },
    2: {
      label: 'Generation 2 · Parents & Siblings',
      hint: 'Mother, Father, Uncles, Aunts & their siblings',
    },
    3: {
      label: 'Generation 3 · Children & Cousins',
      hint: 'Brothers, sisters, partners & cousins',
    },
    4: {
      label: 'Generation 4 · Grandchildren',
      hint: 'Younger family members carrying every memory forward',
    },
  };
  return (
    shortMap[displayIndex] || {
      label: `Generation ${displayIndex}`,
      hint: `Family generation tier ${displayIndex}`,
    }
  );
}

export function computeDerivedCousins(members = [], relationships = []) {
  const ids = new Set(members.map((m) => m.id));
  const childrenOf = new Map();
  const siblingsOf = new Map();

  for (const m of members) {
    childrenOf.set(m.id, new Set());
    siblingsOf.set(m.id, new Set());
  }

  for (const e of relationships) {
    if (!ids.has(e.fromMemberId) || !ids.has(e.toMemberId)) continue;
    if (e.type === 'parent') {
      childrenOf.get(e.fromMemberId).add(e.toMemberId);
    } else if (e.type === 'child') {
      childrenOf.get(e.toMemberId).add(e.fromMemberId);
    } else if (e.type === 'sibling') {
      siblingsOf.get(e.fromMemberId).add(e.toMemberId);
      siblingsOf.get(e.toMemberId).add(e.fromMemberId);
    }
  }

  // Members sharing a common parent are siblings
  for (const kids of childrenOf.values()) {
    const arr = Array.from(kids);
    for (let i = 0; i < arr.length; i += 1) {
      for (let j = i + 1; j < arr.length; j += 1) {
        siblingsOf.get(arr[i]).add(arr[j]);
        siblingsOf.get(arr[j]).add(arr[i]);
      }
    }
  }

  const seen = new Set();
  const result = [];
  for (const [p1, sibs] of siblingsOf.entries()) {
    for (const p2 of sibs) {
      for (const c1 of childrenOf.get(p1) || []) {
        for (const c2 of childrenOf.get(p2) || []) {
          if (c1 === c2 || siblingsOf.get(c1)?.has(c2)) continue;
          const a = c1 < c2 ? c1 : c2;
          const b = c1 < c2 ? c2 : c1;
          const key = `${a}__${b}`;
          if (seen.has(key)) continue;
          seen.add(key);
          result.push({
            id: `cousin-${key}`,
            memberAId: a,
            memberBId: b,
            viaParentAId: c1 === a ? p1 : p2,
            viaParentBId: c1 === a ? p2 : p1,
            label: 'Cousin',
          });
        }
      }
    }
  }
  return result;
}

export function buildMemberOverview(members = [], levels = {}) {
  const totalMembers = members.length;
  const uniqueLevels = Object.keys(levels).length
    ? Array.from(new Set(Object.values(levels))).sort((a, b) => a - b)
    : [];
  const totalGenerations = uniqueLevels.length;

  let grandparentsCount = 0;
  let parentsCount = 0;
  let childrenGrandchildrenCount = 0;

  for (const m of members) {
    const lvl = levels[m.id] || 1;
    const text = `${m.generation || ''} ${m.relation || ''}`.toLowerCase();
    if (
      /grand\s*(parent|mother|father)|nana|nani|dada|dadi|great[\s-]*grand/.test(text) ||
      (totalGenerations >= 3 && lvl === 1)
    ) {
      grandparentsCount += 1;
    } else if (
      /mother|father|mom|dad|parent|uncle|aunt|chacha|chachi|mama|mami|mausi|bua|tau|tai/.test(text) ||
      (totalGenerations >= 3 && lvl === 2)
    ) {
      parentsCount += 1;
    } else if (
      /child|son\b|daughter|kid|grand\s*(child|son|daughter)|niece|nephew/.test(text) ||
      (totalGenerations >= 3 && lvl >= 3)
    ) {
      childrenGrandchildrenCount += 1;
    }
  }

  return {
    totalMembers,
    totalGenerations,
    grandparentsCount,
    parentsCount,
    childrenGrandchildrenCount,
  };
}

export function mapApiMemberToUi(api) {
  return {
    id: api.id,
    workspaceId: api.workspace_id,
    name: api.name,
    relation: api.relation || 'Family Relative',
    generation: api.generation || '',
    generationLevel: api.generation_level || null,
    role: api.role || 'Contributor',
    gender: api.gender || '',
    birthDate: api.birth_date || '',
    birthYear: api.birth_year || null,
    deathDate: api.death_date || '',
    city: api.city || '',
    location: api.location || api.city || '',
    language: api.language || 'Hindi',
    phone: api.phone || '',
    email: api.email || '',
    bio: api.bio || '',
    avatarUrl: api.photo_url || '',
    initials: getInitials(api.name),
    avatarBg: getAvatarTone(api.id || api.name),
    memoryCount: api.memory_count || 0,
    photoCount: api.photo_count || 0,
    latestBiography: api.latest_biography || null,
    _fromApi: true,
  };
}

export function mapApiRelationshipToUi(api) {
  return {
    id: api.id,
    fromMemberId: api.from_member_id,
    toMemberId: api.to_member_id,
    type: api.relationship_type,
    notes: api.notes || '',
    derived: Boolean(api.derived),
    _fromApi: true,
  };
}

export function buildMemberEvents(member, memberMemories = []) {
  const events = [];
  if (member.birthDate || member.birthYear) {
    events.push({
      id: `${member.id}-birth`,
      title: 'Birth',
      date: member.birthDate ? formatDateSafe(member.birthDate) : String(member.birthYear),
      type: 'birthday',
    });
  }
  if (member.deathDate) {
    events.push({
      id: `${member.id}-death`,
      title: 'Remembrance',
      date: formatDateSafe(member.deathDate),
      type: 'remembrance',
    });
  }
  for (const mem of memberMemories.slice(0, 5)) {
    events.push({
      id: `mem-ev-${mem.id}`,
      title: mem.title,
      date: mem.date || (mem.memory_date ? formatDateSafe(mem.memory_date) : mem.year ? String(mem.year) : ''),
      type: 'memory',
      memoryId: mem.id,
    });
  }
  return events;
}
