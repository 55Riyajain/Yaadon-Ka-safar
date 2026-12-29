// Shared helpers for Sarvam AI languages and human-readable Prism formatting.

export const SARVAM_LANGUAGES = [
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'en-IN', label: 'English' },
  { code: 'bn-IN', label: 'Bengali' },
  { code: 'ta-IN', label: 'Tamil' },
  { code: 'te-IN', label: 'Telugu' },
  { code: 'mr-IN', label: 'Marathi' },
  { code: 'gu-IN', label: 'Gujarati' },
  { code: 'pa-IN', label: 'Punjabi' },
  { code: 'kn-IN', label: 'Kannada' },
  { code: 'ml-IN', label: 'Malayalam' },
  { code: 'od-IN', label: 'Odia' },
];

export const BULBUL_SPEAKERS = [
  { id: '', label: 'Default voice (server config)' },
  { id: 'kavya_hi_conversational', label: 'Kavya (Hindi conversational)' },
  { id: 'simran_en_customer', label: 'Simran (English clear)' },
  { id: 'anushka', label: 'Anushka (Warm narrator)' },
  { id: 'abhilash', label: 'Abhilash (Calm storyteller)' },
];

export function languageLabelToCode(label) {
  if (!label) return 'hi-IN';
  const norm = String(label).trim().toLowerCase();
  if (/^[a-z]{2}-in$/i.test(norm)) return norm.slice(0, 2) + '-IN';
  const found = SARVAM_LANGUAGES.find(
    (l) => l.label.toLowerCase() === norm || norm.startsWith(l.label.toLowerCase())
  );
  if (found) return found.code;
  if (norm.includes('english')) return 'en-IN';
  if (norm.includes('hindi')) return 'hi-IN';
  return 'hi-IN';
}

export function codeToLanguageLabel(code) {
  const found = SARVAM_LANGUAGES.find((l) => l.code === code);
  return found ? found.label : 'Hindi';
}

function pickDecisionValue(node) {
  if (node == null) return null;
  if (typeof node === 'string' || typeof node === 'boolean') return node;
  if (typeof node === 'object') {
    return node.choice ?? node.value ?? node.answer ?? null;
  }
  return null;
}

function pickConfidence(node) {
  if (!node || typeof node !== 'object') return null;
  if (typeof node.confidence === 'number') return Math.round(node.confidence * 100);
  if (typeof node.probability === 'number') return Math.round(node.probability * 100);
  return null;
}

function isTruthyAnswer(val) {
  if (val === true) return true;
  if (typeof val === 'string') {
    return ['yes', 'true', '1'].includes(val.trim().toLowerCase());
  }
  return false;
}

export function formatPrismSummary(data) {
  if (!data || typeof data !== 'object') return null;
  const decisions = data.answers || data.decisions || data;
  if (!decisions || typeof decisions !== 'object') return null;

  const catNode = decisions.category;
  const sensNode = decisions.sensitivity;
  const audioNode = decisions.has_audio_worthy_story;
  const histNode = decisions.contains_historical_detail;

  const category = pickDecisionValue(catNode);
  const sensitivity = pickDecisionValue(sensNode);
  const audioWorthy = isTruthyAnswer(pickDecisionValue(audioNode));
  const historicalDetail = isTruthyAnswer(pickDecisionValue(histNode));

  const tags = [];
  if (category) tags.push(String(category).toLowerCase());
  if (audioWorthy) tags.push('audio-worthy');
  if (historicalDetail) tags.push('historical-detail');

  return {
    category: category ? String(category) : null,
    categoryConfidence: pickConfidence(catNode),
    sensitivity: sensitivity ? String(sensitivity) : null,
    sensitivityConfidence: pickConfidence(sensNode),
    audioWorthy,
    historicalDetail,
    tags,
  };
}

export function extractDocAiText(payload) {
  if (!payload) return '';
  if (typeof payload === 'string') return payload;
  if (typeof payload !== 'object') return String(payload);

  const direct =
    payload.markdown ||
    payload.text ||
    payload.extracted_text ||
    payload.content ||
    (payload.result && (payload.result.markdown || payload.result.text || payload.result.content));
  if (typeof direct === 'string' && direct.trim()) return direct.trim();

  if (Array.isArray(payload.pages)) {
    const joined = payload.pages
      .map((p) => (typeof p === 'string' ? p : p?.markdown || p?.text || p?.content || ''))
      .filter(Boolean)
      .join('\n\n');
    if (joined.trim()) return joined.trim();
  }

  return JSON.stringify(payload, null, 2);
}

export function extractYearFromText(text) {
  if (!text) return '';
  const match = String(text).match(/\b(19[0-9]{2}|20[0-2][0-9])\b/);
  return match ? match[1] : '';
}
