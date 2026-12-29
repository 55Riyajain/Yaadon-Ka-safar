import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, GitFork, LayoutGrid, Loader2, RefreshCw, UserPlus } from 'lucide-react';
import { Button } from '../components/Button';
import { FamilyMemberCard } from '../components/FamilyMemberCard';
import { FamilyTree } from '../components/FamilyTree';
import { FamilyOverviewBar } from '../components/family/FamilyOverviewBar';
import { AddEditMemberModal } from '../components/family/AddEditMemberModal';
import { MemberProfileDrawer } from '../components/family/MemberProfileDrawer';
import { FamilyAiPanel } from '../components/family/FamilyAiPanel';
import {
  buildMemberOverview,
  computeDerivedCousins,
  computeGenerationLevels,
  mapApiMemberToUi,
  mapApiRelationshipToUi,
  wouldCreateCycleLocal,
} from '../components/family/familyTreeUtils';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { useLanguage } from '../i18n/LanguageContext';

const SAVED_MEMBERS_KEY = 'yaadon_saved_members_v1';

function loadSavedIds(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function FamilyMembers({
  members: localMembers = [],
  relationships: localRelationships = [],
  memories = [],
  photos = [],
  spaceName,
  onAddMember,
  onDeleteMember,
  onAddRelationship,
  onRemoveRelationship,
  onShowToast,
}) {
  const { t } = useLanguage();
  const [viewMode, setViewMode] = useState('tree'); // tree | cards
  const [genFilter, setGenFilter] = useState('All');
  const [selectedId, setSelectedId] = useState('');
  const [savedMemberIds, setSavedMemberIds] = useState(() => loadSavedIds(SAVED_MEMBERS_KEY));

  const toggleSavedMember = (memberId) => {
    setSavedMemberIds((prev) => {
      const exists = prev.includes(memberId);
      const next = exists ? prev.filter((id) => id !== memberId) : [...prev, memberId];
      try {
        localStorage.setItem(SAVED_MEMBERS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      onShowToast?.(exists ? t('common.unsavedNotice') : t('common.savedNotice'));
      return next;
    });
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [editingMember, setEditingMember] = useState(null);
  const [presetGen, setPresetGen] = useState('');

  // Local edits for preview mode (when backend session isn't connected)
  const [localPatches, setLocalPatches] = useState({});
  const [localRelPatches, setLocalRelPatches] = useState({});

  // Backend-synced Family Tree state (used whenever JWT session is active)
  const [useBackend, setUseBackend] = useState(() => hasAccessToken());
  const [apiMembers, setApiMembers] = useState([]);
  const [apiRelationships, setApiRelationships] = useState([]);
  const [apiCousins, setApiCousins] = useState(null);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  const refreshFromBackend = useCallback(async () => {
    if (!hasAccessToken()) {
      setUseBackend(false);
      return;
    }
    setApiLoading(true);
    setApiError('');
    const res = await sarvamApi.getFamilyTreeV2();
    setApiLoading(false);
    if (!res.ok || !res.data) {
      setApiError(res.error || 'Could not load family tree right now.');
      return;
    }
    setUseBackend(true);
    setApiMembers((res.data.members || []).map(mapApiMemberToUi));
    setApiRelationships((res.data.relationships || []).map(mapApiRelationshipToUi));
    setApiCousins(
      (res.data.derived_cousins || []).map((c) => ({
        id: `cousin-${c.member_a_id}-${c.member_b_id}`,
        memberAId: c.member_a_id,
        memberBId: c.member_b_id,
        viaParentAId: c.via_parent_a_id,
        viaParentBId: c.via_parent_b_id,
        label: c.label || 'Cousin',
      }))
    );
  }, []);

  useEffect(() => {
    if (hasAccessToken()) {
      refreshFromBackend();
    }
  }, [refreshFromBackend]);

  const activeMembers = useMemo(() => {
    if (useBackend) return apiMembers;
    return localMembers.map((m) => (localPatches[m.id] ? { ...m, ...localPatches[m.id] } : m));
  }, [useBackend, apiMembers, localMembers, localPatches]);

  const activeRelationships = useMemo(() => {
    if (useBackend) return apiRelationships;
    return localRelationships.map((r) =>
      localRelPatches[r.id] ? { ...r, ...localRelPatches[r.id] } : r
    );
  }, [useBackend, apiRelationships, localRelationships, localRelPatches]);

  const generationLevels = useMemo(
    () => computeGenerationLevels(activeMembers, activeRelationships),
    [activeMembers, activeRelationships]
  );

  const overview = useMemo(
    () => buildMemberOverview(activeMembers, generationLevels),
    [activeMembers, generationLevels]
  );

  const derivedCousins = useMemo(
    () =>
      useBackend && apiCousins
        ? apiCousins
        : computeDerivedCousins(activeMembers, activeRelationships),
    [useBackend, apiCousins, activeMembers, activeRelationships]
  );

  const dynamicGenFilters = useMemo(() => {
    const levels = Array.from(new Set(Object.values(generationLevels))).sort((a, b) => a - b);
    return ['All', ...levels.map((l) => `Gen ${l}`)];
  }, [generationLevels]);

  const filteredCards = useMemo(() => {
    if (genFilter === 'All') return activeMembers;
    const target = parseInt(genFilter.replace('Gen ', ''), 10);
    return activeMembers.filter((m) => generationLevels[m.id] === target);
  }, [activeMembers, genFilter, generationLevels]);

  const selectedMember = useMemo(
    () => activeMembers.find((m) => m.id === selectedId) || null,
    [activeMembers, selectedId]
  );

  const openAddModal = (preset = '') => {
    setModalMode('add');
    setEditingMember(null);
    setPresetGen(typeof preset === 'string' ? preset : '');
    setModalOpen(true);
  };

  const openEditModal = (member) => {
    setModalMode('edit');
    setEditingMember(member);
    setPresetGen('');
    setModalOpen(true);
  };

  const handleSaveMember = async ({ mode, memberId, data, photoFile, relationshipLink }) => {
    if (useBackend && hasAccessToken()) {
      const payload = {
        name: data.name,
        relation: data.relation,
        generation: data.generation || undefined,
        generation_level: data.generationLevel || undefined,
        role: data.role || 'Contributor',
        gender: data.gender || undefined,
        birth_date: data.birthDate || undefined,
        birth_year: data.birthYear || undefined,
        death_date: data.deathDate || undefined,
        city: data.city || undefined,
        location: data.location || undefined,
        language: data.language || undefined,
        phone: data.phone || undefined,
        email: data.email || undefined,
        bio: data.bio || undefined,
      };
      if (mode === 'add' && relationshipLink) {
        payload.related_member_id = relationshipLink.relatedMemberId;
        payload.relationship_type = relationshipLink.type;
      }

      const res =
        mode === 'edit' && memberId
          ? await sarvamApi.updateFamilyMemberV2(memberId, payload)
          : await sarvamApi.createFamilyMemberV2(payload);

      if (!res.ok || !res.data) {
        throw new Error(res.error || 'Could not save family member.');
      }

      if (photoFile) {
        const photoRes = await sarvamApi.uploadMemberPhoto(res.data.id, photoFile);
        if (!photoRes.ok) {
          onShowToast?.('Member saved, but profile photo upload failed.');
        }
      }

      await refreshFromBackend();
      setSelectedId(res.data.id);
      onShowToast?.(mode === 'edit' ? 'Family profile updated' : 'Added to family tree');
      return;
    }

    // Local preview mode fallback
    if (mode === 'edit' && memberId) {
      setLocalPatches((prev) => ({
        ...prev,
        [memberId]: {
          ...data,
          avatarUrl: data.avatarUrl || prev[memberId]?.avatarUrl || '',
        },
      }));
      onShowToast?.('Family profile updated');
      return;
    }

    const created = onAddMember?.({
      ...data,
      avatarUrl: data.avatarUrl || '',
    });
    if (created?.id && relationshipLink) {
      onAddRelationship?.({
        fromMemberId: created.id,
        toMemberId: relationshipLink.relatedMemberId,
        type: relationshipLink.type,
      });
    }
    if (created?.id) setSelectedId(created.id);
  };

  const handleDeleteMember = async (memberId) => {
    if (useBackend && hasAccessToken()) {
      const res = await sarvamApi.deleteFamilyMemberV2(memberId);
      if (!res.ok) {
        onShowToast?.(res.error || 'Could not remove family member.');
        return;
      }
      await refreshFromBackend();
      onShowToast?.('Member removed. Connected memories & photos were kept safe.');
      return;
    }
    onDeleteMember?.(memberId);
  };

  const handleAddRelationship = async ({ fromMemberId, toMemberId, type }) => {
    if (fromMemberId === toMemberId) {
      throw new Error('A family member cannot be linked to themselves.');
    }
    if (useBackend && hasAccessToken()) {
      const res = await sarvamApi.createFamilyRelationshipV2({
        from_member_id: fromMemberId,
        to_member_id: toMemberId,
        relationship_type: type,
      });
      if (!res.ok) {
        throw new Error(res.error || 'Could not create relationship.');
      }
      await refreshFromBackend();
      onShowToast?.('Relationship linked');
      return;
    }

    if (wouldCreateCycleLocal(activeRelationships, fromMemberId, toMemberId, type)) {
      throw new Error('Invalid relationship: this would create a circular ancestry loop.');
    }
    onAddRelationship?.({ fromMemberId, toMemberId, type });
  };

  const handleUpdateRelationship = async (relationshipId, { type }) => {
    if (useBackend && hasAccessToken()) {
      const res = await sarvamApi.updateFamilyRelationshipV2(relationshipId, {
        relationship_type: type,
      });
      if (!res.ok) {
        throw new Error(res.error || 'Could not update relationship.');
      }
      await refreshFromBackend();
      onShowToast?.('Relationship updated');
      return;
    }

    const existing = activeRelationships.find((r) => r.id === relationshipId);
    if (
      existing &&
      wouldCreateCycleLocal(
        activeRelationships,
        existing.fromMemberId,
        existing.toMemberId,
        type,
        relationshipId
      )
    ) {
      throw new Error('Invalid update: this would create a circular ancestry loop.');
    }
    setLocalRelPatches((prev) => ({ ...prev, [relationshipId]: { type } }));
    onShowToast?.('Relationship updated');
  };

  const handleRemoveRelationship = async (relationshipId) => {
    if (useBackend && hasAccessToken()) {
      const res = await sarvamApi.deleteFamilyRelationshipV2(relationshipId);
      if (!res.ok) {
        onShowToast?.(res.error || 'Could not remove relationship.');
        return;
      }
      await refreshFromBackend();
      onShowToast?.('Relationship removed');
      return;
    }
    onRemoveRelationship?.(relationshipId);
  };

  const handleBioUpdated = (memberId, bioText) => {
    if (useBackend) {
      setApiMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, bio: bioText } : m)));
    } else {
      setLocalPatches((prev) => ({
        ...prev,
        [memberId]: { ...(prev[memberId] || {}), bio: bioText },
      }));
    }
  };

  const handleCopyInvite = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.origin + '/signup').catch(() => {});
    }
    onShowToast?.('Family invite link copied');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-plum-ink font-medium">
            Family Tree &amp; Generations
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5">
            Explore relationships, biographies, and memories across{' '}
            <span className="tabular-nums font-medium">{overview.totalGenerations}</span>{' '}
            {overview.totalGenerations === 1 ? 'generation' : 'generations'} in{' '}
            {spaceName || 'your family space'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-beige border border-beige-border">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'tree'
                  ? 'bg-warm-white text-plum-ink shadow-xs'
                  : 'text-taupe hover:text-plum-ink'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              Family Tree
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'cards'
                  ? 'bg-warm-white text-plum-ink shadow-xs'
                  : 'text-taupe hover:text-plum-ink'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Member Cards
            </button>
          </div>
          {useBackend && (
            <Button variant="outline" size="md" onClick={refreshFromBackend} disabled={apiLoading}>
              <RefreshCw className={`w-4 h-4 text-lavender ${apiLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          )}
          <Button variant="outline" size="md" onClick={handleCopyInvite}>
            <Copy className="w-4 h-4 text-taupe" />
            Invite
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => openAddModal()}
            className="!bg-lavender hover:!bg-lavender-hover"
          >
            <UserPlus className="w-4 h-4" />
            Add Member
          </Button>
        </div>
      </div>

      {/* Family Overview Cards */}
      <FamilyOverviewBar overview={overview} />

      {apiError && (
        <div className="rounded-2xl bg-[#FBECE9] border border-[#EBC6BF] px-4 py-3 text-xs text-[#6B2B1E] flex items-center justify-between gap-3">
          <span>{apiError}</span>
          <button
            type="button"
            onClick={refreshFromBackend}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {apiLoading && activeMembers.length === 0 ? (
        <div className="rounded-3xl bg-warm-white border border-beige-border py-16 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-lavender mx-auto" />
          <p className="text-sm text-taupe">Loading your family tree…</p>
        </div>
      ) : viewMode === 'tree' ? (
        <FamilyTree
          members={activeMembers}
          relationships={activeRelationships}
          derivedCousins={derivedCousins}
          memories={memories}
          photos={photos}
          selectedId={selectedId}
          onSelectMember={setSelectedId}
          onOpenAddMember={openAddModal}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {dynamicGenFilters.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenFilter(g)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  genFilter === g
                    ? 'bg-lavender text-white'
                    : 'bg-beige text-umber hover:bg-lavender-soft hover:text-plum-ink'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {activeMembers.length === 0 ? (
            <div className="rounded-3xl bg-warm-white border border-beige-border py-16 px-6 text-center">
              <p className="font-serif text-2xl text-plum-ink">No family members yet</p>
              <p className="text-sm text-umber mt-2 max-w-md mx-auto">
                Add relatives to grow your family tree across generations.
              </p>
              <div className="mt-6 flex justify-center">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => openAddModal('Grandparents')}
                  className="!bg-lavender hover:!bg-lavender-hover"
                >
                  <UserPlus className="w-4 h-4" />
                  Add First Member
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCards.map((member) => {
                const memberMemories = memories.filter(
                  (m) => m.memberId === member.id || m.memberName === member.name
                );
                return (
                  <div
                    key={member.id}
                    onClick={() => setSelectedId(member.id)}
                    className="cursor-pointer"
                  >
                    <FamilyMemberCard
                      member={member}
                      memories={memberMemories}
                      saved={savedMemberIds.includes(member.id)}
                      onSave={() => toggleSavedMember(member.id)}
                      onDelete={() => handleDeleteMember(member.id)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Selected Member Profile Drawer */}
      {selectedMember && (
        <MemberProfileDrawer
          member={selectedMember}
          members={activeMembers}
          relationships={activeRelationships}
          derivedCousins={derivedCousins}
          memories={memories}
          photos={photos}
          onSelectMember={setSelectedId}
          onClose={() => setSelectedId('')}
          onEditMember={openEditModal}
          onDeleteMember={handleDeleteMember}
          onAddRelationship={handleAddRelationship}
          onUpdateRelationship={handleUpdateRelationship}
          onRemoveRelationship={handleRemoveRelationship}
          onMemberBioUpdated={handleBioUpdated}
          onShowToast={onShowToast}
        />
      )}

      {/* Ask Family Tree AI (Sarvam Prism + 105B) */}
      <FamilyAiPanel memberCount={activeMembers.length} />

      {/* Add / Edit Family Member Modal */}
      <AddEditMemberModal
        open={modalOpen}
        mode={modalMode}
        initialMember={editingMember}
        presetGeneration={presetGen}
        existingMembers={activeMembers}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveMember}
      />
    </div>
  );
}

export default FamilyMembers;
