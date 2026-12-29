import { FAMILY_IMAGES } from '../data/familyMembers';

export function isBackendMemoryId(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function mapBackendMemoryToLocal(apiMem, fallbackPhotoUrl) {
  const storyText = (apiMem.generated_story || '').trim();
  const transcriptText = (apiMem.transcript || '').trim();
  const paragraphs = (storyText || transcriptText || apiMem.description || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const dateStr = apiMem.memory_date || new Date().toISOString().slice(0, 10);
  const parsedYear = parseInt(String(dateStr).slice(0, 4), 10) || new Date().getFullYear();

  return {
    id: apiMem.id,
    backendId: apiMem.id,
    title: apiMem.title,
    memberId: apiMem.family_member_id || '',
    memberName: apiMem.family_member_name || 'Family Member',
    relation: apiMem.family_member_relation || 'Family Relative',
    language: apiMem.language || 'hi-IN',
    year: parsedYear,
    date: dateStr,
    location: apiMem.location || 'Family Home',
    category: apiMem.category || 'Childhood',
    aiCategory: apiMem.ai_category || '',
    aiSummary: apiMem.description || '',
    sensitivityLevel: apiMem.sensitivity_level || '',
    durationSec: apiMem.duration_sec || 0,
    hasAudio: Boolean(apiMem.original_audio_url),
    originalAudioUrl: apiMem.original_audio_url || '',
    narratedAudioUrl: apiMem.narrated_audio_url || '',
    hasRecordingConsent: Boolean(apiMem.has_recording_consent),
    isFavorite: Boolean(apiMem.is_favorite),
    imageUrl: fallbackPhotoUrl || FAMILY_IMAGES.monsoonChai,
    imageCaption: `${apiMem.title} — saved in your family workspace.`,
    description: apiMem.description || (storyText || transcriptText).slice(0, 200),
    story: paragraphs,
    transcript: transcriptText
      ? [
          {
            time: '00:00',
            speaker: (apiMem.family_member_name || 'Speaker').split(' ')[0],
            text: transcriptText,
          },
        ]
      : [],
    tags: Array.isArray(apiMem.ai_tags) ? apiMem.ai_tags : [],
  };
}
