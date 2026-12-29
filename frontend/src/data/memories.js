export const MEMORY_CATEGORIES = [
  'Childhood',
  'Family Events',
  'Festivals',
  'Travel',
  'Wedding',
  'Recipes',
  'Traditions',
  'Journeys',
  'Letters',
  'Milestones',
];

export const RECORDING_PROMPTS = [
  'What is one meal that instantly reminds you of your childhood home?',
  'Tell the story behind your favorite photograph in our family album.',
  'How did our grandparents first meet, and what do you remember most about that day?',
  'What was a typical monsoon evening like when you were growing up?',
  'What piece of advice would you love our younger generation to keep forever?',
];

// Empty default ready to be populated from the FastAPI backend
export const INITIAL_MEMORIES = [];

export function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return 'Written note';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
