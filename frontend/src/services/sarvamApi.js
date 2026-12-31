// Centralized API client for the FastAPI backend.
// Keeps Sarvam AI API keys on the backend and stores the JWT only for this browser tab's session.

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const ACCESS_TOKEN_SESSION_KEY = 'yaadon_ka_safar_access_token_v1';

function readSessionToken() {
  try {
    return typeof window === 'undefined'
      ? ''
      : window.sessionStorage.getItem(ACCESS_TOKEN_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

let memoryAccessToken = readSessionToken();

export function setAccessToken(token) {
  memoryAccessToken = typeof token === 'string' ? token.trim() : '';
  try {
    if (memoryAccessToken) {
      window.sessionStorage.setItem(ACCESS_TOKEN_SESSION_KEY, memoryAccessToken);
    } else {
      window.sessionStorage.removeItem(ACCESS_TOKEN_SESSION_KEY);
    }
  } catch {
    // The in-memory session remains usable when browser storage is unavailable.
  }
}

export function getAccessToken() {
  return memoryAccessToken;
}

export function clearAccessToken() {
  memoryAccessToken = '';
  try {
    window.sessionStorage.removeItem(ACCESS_TOKEN_SESSION_KEY);
  } catch {
    // The in-memory session is already cleared.
  }
}

export function hasAccessToken() {
  return Boolean(memoryAccessToken);
}

async function apiRequest(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const headers = { ...(options.headers || {}) };

  if (memoryAccessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${memoryAccessToken}`;
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.json !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body:
        options.json !== undefined
          ? JSON.stringify(options.json)
          : options.body,
    });

    if (options.expectBlob) {
      if (!response.ok) {
        let errorMsg = `Request failed (HTTP ${response.status}).`;
        try {
          const errBody = await response.json();
          if (errBody?.detail) errorMsg = String(errBody.detail);
        } catch {
          // Keep default message
        }
        return { ok: false, status: response.status, data: null, error: errorMsg };
      }
      const blob = await response.blob();
      return {
        ok: true,
        status: response.status,
        data: blob,
        headers: response.headers,
        error: '',
      };
    }

    const text = await response.text();
    let parsed = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw_text: text };
      }
    }

    if (!response.ok) {
      const detail =
        (parsed && typeof parsed === 'object' && (parsed.detail || parsed.error || parsed.message)) ||
        (response.status === 401
          ? 'This action is unavailable right now.'
          : response.status === 502 || response.status === 504
            ? 'Service is temporarily unavailable. Please try again shortly.'
            : `Request failed (HTTP ${response.status}).`);
      return { ok: false, status: response.status, data: parsed, error: String(detail) };
    }

    return { ok: true, status: response.status, data: parsed, error: '' };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'Service is temporarily unavailable. Please try again shortly.',
    };
  }
}

export const sarvamApi = {
  // Health & Capabilities
  health: () => apiRequest('/api/health'),
  capabilities: () => apiRequest('/api/sarvam/capabilities'),
  usage: (limit = 25) => apiRequest(`/api/sarvam/usage?limit=${limit}`),
  coworkSchema: () => apiRequest('/api/sarvam/cowork/export-schema'),

  // Auth (optional backend session connect)
  login: (email, password) =>
    apiRequest('/api/auth/login', { method: 'POST', json: { email, password } }),
  register: (payload) =>
    apiRequest('/api/auth/register', { method: 'POST', json: payload }),
  me: () => apiRequest('/api/auth/me'),
  updateProfile: (payload) =>
    apiRequest('/api/auth/me', { method: 'PUT', json: payload }),

  // Family space
  myFamilySpace: () => apiRequest('/api/families/me'),
  createFamilySpace: (payload) =>
    apiRequest('/api/families', { method: 'POST', json: payload }),
  updateFamilySpace: (familyId, payload) =>
    apiRequest(`/api/families/${encodeURIComponent(familyId)}`, {
      method: 'PUT',
      json: payload,
    }),

  // Consents
  listConsents: () => apiRequest('/api/sarvam/consents'),
  createConsent: (payload) =>
    apiRequest('/api/sarvam/consents', { method: 'POST', json: payload }),
  revokeConsent: (id) =>
    apiRequest(`/api/sarvam/consents/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),

  // 1. Sarvam 105B (Grounded Family History Q&A & Story Generation)
  askHistory: (question, familyMemberId = null, maxSources = 5) =>
    apiRequest('/api/chat/ask', {
      method: 'POST',
      json: {
        question,
        family_member_id: familyMemberId || undefined,
        max_sources: maxSources,
      },
    }),
  listMemories: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return apiRequest(`/api/memories${suffix ? `?${suffix}` : ''}`);
  },
  getMemory: (memoryId) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}`),
  recordMemory: (formData) =>
    apiRequest('/api/memories/record', {
      method: 'POST',
      body: formData,
    }),
  uploadMemoryAudio: (file) => {
    const form = new FormData();
    form.append('audio_file', file);
    return apiRequest('/api/memories/upload-audio', {
      method: 'POST',
      body: form,
    });
  },
  transcribeMemoryAudio: (file, languageCode = 'hi-IN', mode = 'transcribe') => {
    const form = new FormData();
    form.append('audio_file', file);
    form.append('language_code', languageCode);
    form.append('mode', mode);
    return apiRequest('/api/memories/transcribe', {
      method: 'POST',
      body: form,
    });
  },
  generateMemoryStoryText: ({ transcript, title, memberName, languageCode = 'hi-IN' }) =>
    apiRequest('/api/memories/generate-story', {
      method: 'POST',
      json: {
        transcript,
        title: title || 'Untitled family memory',
        member_name: memberName || undefined,
        language_code: languageCode,
      },
    }),
  updateMemory: (memoryId, payload) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}`, {
      method: 'PUT',
      json: payload,
    }),
  deleteMemory: (memoryId) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}`, {
      method: 'DELETE',
    }),
  generateMemoryStory: (memoryId, languageCode) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}/generate-story`, {
      method: 'POST',
      json: { language_code: languageCode || undefined },
    }),
  generateStoryFromText: ({ transcript, title, memberName, languageCode = 'en-IN' }) =>
    apiRequest('/api/sarvam/story/generate', {
      method: 'POST',
      json: {
        transcript,
        title: title || 'Untitled family memory',
        member_name: memberName || undefined,
        language_code: languageCode,
      },
    }),
  summarizeMemoryText: ({ text, title = '', languageCode = 'en-IN' }) =>
    apiRequest('/api/sarvam/story/summarize', {
      method: 'POST',
      json: { text, title, language_code: languageCode },
    }),
  suggestMemoryMetadata: ({ text, languageCode = 'en-IN' }) =>
    apiRequest('/api/sarvam/story/suggest-metadata', {
      method: 'POST',
      json: { text, language_code: languageCode },
    }),
  extractTimelineEntities: (memories) =>
    apiRequest('/api/sarvam/timeline/extract', {
      method: 'POST',
      json: { memories },
    }),

  // 2. Token Factory
  listModels: () => apiRequest('/api/sarvam/models'),
  chatCompletion: (messages, model, temperature = 0.2, maxTokens = 600) =>
    apiRequest('/api/sarvam/chat', {
      method: 'POST',
      json: { messages, model: model || undefined, temperature, max_tokens: maxTokens },
    }),

  // 3. Sarvam Prism
  classifyText: (text) =>
    apiRequest('/api/sarvam/prism/classify-memory', { method: 'POST', json: { text } }),
  classifyMemory: (memoryId) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}/classify`, { method: 'POST' }),

  // 4. Saaras STT
  transcribeAudio: (file, languageCode = 'hi-IN', mode = 'transcribe') => {
    const form = new FormData();
    form.append('file', file);
    form.append('language_code', languageCode);
    form.append('mode', mode);
    return apiRequest('/api/sarvam/saaras/transcribe', { method: 'POST', body: form });
  },
  transcribeMemory: (memoryId, languageCode) => {
    const qs = languageCode ? `?language_code=${encodeURIComponent(languageCode)}` : '';
    return apiRequest(`/api/memories/${encodeURIComponent(memoryId)}/transcribe${qs}`, {
      method: 'POST',
    });
  },

  // 5. Bulbul TTS
  speakText: (text, languageCode = 'hi-IN', speaker) =>
    apiRequest('/api/sarvam/bulbul/speak', {
      method: 'POST',
      json: { text, language_code: languageCode, speaker: speaker || undefined },
      expectBlob: true,
    }),
  narrateMemory: (memoryId, languageCode, speaker, useStory = true) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}/narrate`, {
      method: 'POST',
      json: {
        language_code: languageCode || undefined,
        speaker: speaker || undefined,
        use_story: useStory,
      },
    }),

  // 6. Dictate (short clip <= 30s)
  dictateClip: (file, languageCode = 'auto', style = 'clean') => {
    const form = new FormData();
    form.append('file', file);
    form.append('language_code', languageCode);
    if (style) form.append('style', style);
    return apiRequest('/api/sarvam/dictate', { method: 'POST', body: form });
  },

  // 7. Mayura / Sarvam Translate
  translateText: (input, sourceLanguageCode = 'auto', targetLanguageCode = 'en-IN', model = 'mayura:v1') =>
    apiRequest('/api/sarvam/translate', {
      method: 'POST',
      json: {
        input,
        source_language_code: sourceLanguageCode,
        target_language_code: targetLanguageCode,
        model,
      },
    }),
  translateMemory: (memoryId, targetLanguageCode, sourceLanguageCode, model = 'mayura:v1', useStory = true) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}/translate`, {
      method: 'POST',
      json: {
        target_language_code: targetLanguageCode,
        source_language_code: sourceLanguageCode || undefined,
        model,
        use_story: useStory,
      },
    }),

  // 8. Document AI
  submitDocAi: (operation, file, language = 'en-IN', outputFormat = 'markdown', schemaJson = '') => {
    const form = new FormData();
    form.append('file', file);
    if (language) form.append('language', language);
    if (outputFormat) form.append('output_format', outputFormat);
    if (schemaJson) form.append('schema', schemaJson);
    return apiRequest(`/api/sarvam/doc-ai/${encodeURIComponent(operation)}`, {
      method: 'POST',
      body: form,
    });
  },
  docAiStatus: (jobId) =>
    apiRequest(`/api/sarvam/doc-ai/jobs/${encodeURIComponent(jobId)}/status`),
  docAiResults: (jobId) =>
    apiRequest(`/api/sarvam/doc-ai/jobs/${encodeURIComponent(jobId)}/results`),

  // 9. Content Studio (Consent-Gated Voice Cloning & Dubbing)
  listVoices: () => apiRequest('/api/sarvam/voices'),
  createClonedVoice: (form) =>
    apiRequest('/api/sarvam/voices/create', { method: 'POST', body: form }),
  cloneSpeech: (payload) =>
    apiRequest('/api/sarvam/voices/clone', {
      method: 'POST',
      json: payload,
      expectBlob: true,
    }),
  createDubbingJob: (payload) =>
    apiRequest('/api/sarvam/dubbing/jobs', { method: 'POST', json: payload }),
  dubbingStatus: (jobId) =>
    apiRequest(`/api/sarvam/dubbing/jobs/${encodeURIComponent(jobId)}/live-status`),

  // 10. Voice Agents (Samvaad)
  listDeployments: () => apiRequest('/api/sarvam/voice-agents/deployments'),
  listBoards: () => apiRequest('/api/sarvam/voice-agents/boards'),
  listInteractions: (appId) =>
    apiRequest(`/api/sarvam/voice-agents/${encodeURIComponent(appId)}/interactions`),

  // Memory Artifacts
  memoryArtifacts: (memoryId) =>
    apiRequest(`/api/memories/${encodeURIComponent(memoryId)}/artifacts`),

  // 11. Heritage: Family Tree, Relationships, Reminders & Memory Books
  getFamilyTree: (familyId) =>
    apiRequest(`/api/families/${encodeURIComponent(familyId)}/tree`),
  addRelationship: (familyId, payload) =>
    apiRequest(`/api/families/${encodeURIComponent(familyId)}/relationships`, {
      method: 'POST',
      json: payload,
    }),
  deleteRelationship: (familyId, relationshipId) =>
    apiRequest(
      `/api/families/${encodeURIComponent(familyId)}/relationships/${encodeURIComponent(relationshipId)}`,
      { method: 'DELETE' }
    ),
  listReminders: () => apiRequest('/api/reminders'),
  createReminder: (payload) =>
    apiRequest('/api/reminders', { method: 'POST', json: payload }),
  updateReminder: (id, payload) =>
    apiRequest(`/api/reminders/${encodeURIComponent(id)}`, { method: 'PUT', json: payload }),
  deleteReminder: (id) =>
    apiRequest(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listMemoryBooks: () => apiRequest('/api/memory-books'),
  createMemoryBook: (payload) =>
    apiRequest('/api/memory-books', { method: 'POST', json: payload }),
  updateMemoryBook: (id, payload) =>
    apiRequest(`/api/memory-books/${encodeURIComponent(id)}`, { method: 'PUT', json: payload }),
  deleteMemoryBook: (id) =>
    apiRequest(`/api/memory-books/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  onThisDay: () => apiRequest('/api/heritage/on-this-day'),

  // 12. Family Heritage Gallery
  listGalleryItems: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.generation) qs.set('generation', params.generation);
    if (params.albumId) qs.set('album_id', params.albumId);
    if (params.itemType) qs.set('item_type', params.itemType);
    if (params.lifeChapter) qs.set('life_chapter', params.lifeChapter);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest(`/api/gallery${suffix}`);
  },
  uploadGalleryItem: (formData) =>
    apiRequest('/api/gallery', { method: 'POST', body: formData }),
  updateGalleryItem: (id, payload) =>
    apiRequest(`/api/gallery/${encodeURIComponent(id)}`, { method: 'PUT', json: payload }),
  deleteGalleryItem: (id) =>
    apiRequest(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  uploadRestoredPhoto: (id, blob, filename = 'restored.png') => {
    const form = new FormData();
    form.append('file', blob, filename);
    return apiRequest(`/api/gallery/${encodeURIComponent(id)}/restored`, {
      method: 'POST',
      body: form,
    });
  },
  listGalleryAlbums: () => apiRequest('/api/gallery/albums'),
  createGalleryAlbum: (payload) =>
    apiRequest('/api/gallery/albums', { method: 'POST', json: payload }),
  deleteGalleryAlbum: (id) =>
    apiRequest(`/api/gallery/albums/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  galleryOnThisDay: () => apiRequest('/api/gallery/on-this-day'),
  generatePhotoStory: (payload) =>
    apiRequest('/api/gallery/story/generate', { method: 'POST', json: payload }),
  aiSearchGallery: (query, items = []) =>
    apiRequest('/api/gallery/search', {
      method: 'POST',
      json: { query, items },
    }),
  convertGalleryToMemory: (id) =>
    apiRequest(`/api/gallery/${encodeURIComponent(id)}/convert-to-memory`, { method: 'POST' }),

  // 13. Memory Library Intelligence
  generateStoryChapters: (payload) =>
    apiRequest('/api/sarvam/story/chapters', { method: 'POST', json: payload }),
  extractMemoryHighlights: (payload) =>
    apiRequest('/api/sarvam/story/highlights', { method: 'POST', json: payload }),
  detectStoryGaps: (payload) =>
    apiRequest('/api/sarvam/story/gaps', { method: 'POST', json: payload }),
  askSingleMemory: (payload) =>
    apiRequest('/api/sarvam/story/ask', { method: 'POST', json: payload }),
  discoverFamilyConnections: (memories, knownMembers = []) =>
    apiRequest('/api/sarvam/family/connections', {
      method: 'POST',
      json: { memories, known_members: knownMembers },
    }),
  generateFamilyQuiz: (memories, languageCode = 'en-IN', count = 5) =>
    apiRequest('/api/sarvam/family/quiz', {
      method: 'POST',
      json: { memories, language_code: languageCode, count },
    }),

  // 14. Feature 03: Family Photo Gallery (/api/photos & /api/albums)
  uploadPhotos: (formData, onProgress) =>
    new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/api/photos/upload`);
      if (memoryAccessToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${memoryAccessToken}`);
      }
      if (xhr.upload && typeof onProgress === 'function') {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
          }
        };
      }
      xhr.onload = () => {
        let parsed = null;
        try {
          parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          parsed = { raw_text: xhr.responseText };
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve({ ok: true, status: xhr.status, data: parsed, error: '' });
        } else {
          const detail =
            parsed?.detail ||
            parsed?.error ||
            (xhr.status === 401
              ? 'Photo upload is unavailable right now.'
              : `Upload failed (HTTP ${xhr.status}).`);
          resolve({ ok: false, status: xhr.status, data: parsed, error: String(detail) });
        }
      };
      xhr.onerror = () =>
        resolve({
          ok: false,
          status: 0,
          data: null,
          error: 'Could not upload photographs right now. Please try again.',
        });
      xhr.send(formData);
    }),
  listPhotos: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.person) qs.set('person', params.person);
    if (params.year) qs.set('year', String(params.year));
    if (params.city) qs.set('city', params.city);
    if (params.albumId) qs.set('album_id', params.albumId);
    if (params.category) qs.set('category', params.category);
    if (params.generation) qs.set('generation', params.generation);
    if (params.itemType) qs.set('item_type', params.itemType);
    if (params.favorite) qs.set('favorite', 'true');
    if (params.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest(`/api/photos${suffix}`);
  },
  getPhoto: (photoId) =>
    apiRequest(`/api/photos/${encodeURIComponent(photoId)}`),
  updatePhoto: (photoId, payload) =>
    apiRequest(`/api/photos/${encodeURIComponent(photoId)}`, { method: 'PUT', json: payload }),
  deletePhoto: (photoId) =>
    apiRequest(`/api/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' }),
  togglePhotoFavorite: (photoId, isFavorite) =>
    apiRequest(`/api/photos/${encodeURIComponent(photoId)}/favorite`, {
      method: 'POST',
      json: typeof isFavorite === 'boolean' ? { is_favorite: isFavorite } : {},
    }),
  addPhotoStory: (photoId, payload) =>
    apiRequest(`/api/photos/${encodeURIComponent(photoId)}/stories`, {
      method: 'POST',
      json: payload,
    }),
  uploadRestoredPhotoV2: (photoId, blob, filename = 'restored.png') => {
    const form = new FormData();
    form.append('file', blob, filename);
    return apiRequest(`/api/photos/${encodeURIComponent(photoId)}/restored`, {
      method: 'POST',
      body: form,
    });
  },
  listAlbums: () => apiRequest('/api/albums'),
  createAlbum: (payload) =>
    apiRequest('/api/albums', { method: 'POST', json: payload }),
  updateAlbum: (albumId, payload) =>
    apiRequest(`/api/albums/${encodeURIComponent(albumId)}`, { method: 'PUT', json: payload }),
  deleteAlbum: (albumId) =>
    apiRequest(`/api/albums/${encodeURIComponent(albumId)}`, { method: 'DELETE' }),
  addPhotosToAlbum: (albumId, photoIds) =>
    apiRequest(`/api/albums/${encodeURIComponent(albumId)}/photos`, {
      method: 'POST',
      json: { photo_ids: photoIds },
    }),
  removePhotoFromAlbum: (albumId, photoId) =>
    apiRequest(
      `/api/albums/${encodeURIComponent(albumId)}/photos/${encodeURIComponent(photoId)}`,
      { method: 'DELETE' }
    ),

  // 15. Feature 04: Family Tree (/api/family)
  listFamilyMembersV2: () => apiRequest('/api/family/members'),
  createFamilyMemberV2: (payload) =>
    apiRequest('/api/family/members', { method: 'POST', json: payload }),
  getFamilyMemberV2: (memberId) =>
    apiRequest(`/api/family/members/${encodeURIComponent(memberId)}`),
  updateFamilyMemberV2: (memberId, payload) =>
    apiRequest(`/api/family/members/${encodeURIComponent(memberId)}`, {
      method: 'PUT',
      json: payload,
    }),
  deleteFamilyMemberV2: (memberId) =>
    apiRequest(`/api/family/members/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
    }),
  uploadMemberPhoto: (memberId, file) => {
    const form = new FormData();
    form.append('file', file);
    return apiRequest(`/api/family/members/${encodeURIComponent(memberId)}/photo`, {
      method: 'POST',
      body: form,
    });
  },
  listFamilyRelationshipsV2: () => apiRequest('/api/family/relationships'),
  createFamilyRelationshipV2: (payload) =>
    apiRequest('/api/family/relationships', { method: 'POST', json: payload }),
  updateFamilyRelationshipV2: (relationshipId, payload) =>
    apiRequest(`/api/family/relationships/${encodeURIComponent(relationshipId)}`, {
      method: 'PUT',
      json: payload,
    }),
  deleteFamilyRelationshipV2: (relationshipId) =>
    apiRequest(`/api/family/relationships/${encodeURIComponent(relationshipId)}`, {
      method: 'DELETE',
    }),
  getFamilyTreeV2: () => apiRequest('/api/family/tree'),
  getFamilyGenerations: () => apiRequest('/api/family/generations'),
  getMemberMemories: (memberId) =>
    apiRequest(`/api/family/members/${encodeURIComponent(memberId)}/memories`),
  getMemberPhotos: (memberId) =>
    apiRequest(`/api/family/members/${encodeURIComponent(memberId)}/photos`),
  generateMemberBiography: (memberId, languageCode = 'en-IN', save = true) =>
    apiRequest(`/api/family/members/${encodeURIComponent(memberId)}/biography/generate`, {
      method: 'POST',
      json: { language_code: languageCode, save },
    }),
  explainFamilyRelationship: (memberAId, memberBId, languageCode = 'en-IN') =>
    apiRequest('/api/family/ai/explain-relationship', {
      method: 'POST',
      json: { member_a_id: memberAId, member_b_id: memberBId, language_code: languageCode },
    }),
  askFamilyTreeAi: (question, languageCode = 'en-IN') =>
    apiRequest('/api/family/ai/ask', {
      method: 'POST',
      json: { question, language_code: languageCode },
    }),

  // 16. Feature 05: Family Timeline (/api/timeline)
  listTimelineEvents: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.year) qs.set('year', String(params.year));
    if (params.memberId) qs.set('member_id', params.memberId);
    if (params.category) qs.set('category', params.category);
    if (params.city) qs.set('city', params.city);
    if (params.generation) qs.set('generation', params.generation);
    if (params.search) qs.set('search', params.search);
    if (params.order) qs.set('order', params.order);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('page_size', String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest(`/api/timeline/events${suffix}`);
  },
  getTimelineEvent: (eventId) =>
    apiRequest(`/api/timeline/events/${encodeURIComponent(eventId)}`),
  createTimelineEvent: (payload) =>
    apiRequest('/api/timeline/events', { method: 'POST', json: payload }),
  updateTimelineEvent: (eventId, payload) =>
    apiRequest(`/api/timeline/events/${encodeURIComponent(eventId)}`, {
      method: 'PUT',
      json: payload,
    }),
  deleteTimelineEvent: (eventId) =>
    apiRequest(`/api/timeline/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
    }),
  listTimelineYears: () => apiRequest('/api/timeline/years'),
  listTimelineCategories: () => apiRequest('/api/timeline/categories'),
  listEventsByMember: (memberId, order = 'asc') =>
    apiRequest(
      `/api/timeline/family-member/${encodeURIComponent(memberId)}?order=${encodeURIComponent(order)}`
    ),
  uploadEventPhotos: (eventId, files = [], caption = '') => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    if (caption) form.append('caption', caption);
    return apiRequest(`/api/timeline/events/${encodeURIComponent(eventId)}/photos`, {
      method: 'POST',
      body: form,
    });
  },
  linkEventGalleryPhoto: (eventId, photoId, caption = '') => {
    const form = new FormData();
    form.append('photo_id', photoId);
    if (caption) form.append('caption', caption);
    return apiRequest(`/api/timeline/events/${encodeURIComponent(eventId)}/photos`, {
      method: 'POST',
      body: form,
    });
  },
  removeEventPhoto: (eventId, eventPhotoId) =>
    apiRequest(
      `/api/timeline/events/${encodeURIComponent(eventId)}/photos/${encodeURIComponent(eventPhotoId)}`,
      { method: 'DELETE' }
    ),
  connectEventMemory: (eventId, memoryId, note = '') =>
    apiRequest(`/api/timeline/events/${encodeURIComponent(eventId)}/memories`, {
      method: 'POST',
      json: { memory_id: memoryId, note: note || undefined },
    }),
  disconnectEventMemory: (eventId, memoryId) =>
    apiRequest(
      `/api/timeline/events/${encodeURIComponent(eventId)}/memories/${encodeURIComponent(memoryId)}`,
      { method: 'DELETE' }
    ),
  generateEventStory: (eventId, languageCode = 'en-IN', save = true) =>
    apiRequest(`/api/timeline/events/${encodeURIComponent(eventId)}/story/generate`, {
      method: 'POST',
      json: { language_code: languageCode, save },
    }),
  classifyEventCategory: (title, description) =>
    apiRequest('/api/timeline/ai/classify', {
      method: 'POST',
      json: { title, description },
    }),
  summarizeTimelineMilestones: (eventIds = [], languageCode = 'en-IN', generation = '') =>
    apiRequest('/api/timeline/ai/summarize-milestones', {
      method: 'POST',
      json: {
        event_ids: eventIds,
        language_code: languageCode,
        generation: generation || undefined,
      },
    }),

  // 17. Feature 06: Ask Family History AI (/api/ai)
  aiChat: ({
    question,
    conversationId = null,
    languageCode = 'en-IN',
    familyMemberId = null,
    maxSources = 8,
    translateAnswerTo = null,
  }) =>
    apiRequest('/api/ai/chat', {
      method: 'POST',
      json: {
        question,
        conversation_id: conversationId || undefined,
        language_code: languageCode,
        family_member_id: familyMemberId || undefined,
        max_sources: maxSources,
        translate_answer_to: translateAnswerTo || undefined,
      },
    }),
  aiVoiceQuestion: (file, languageCode = 'unknown') => {
    const form = new FormData();
    form.append('audio', file);
    form.append('language_code', languageCode);
    return apiRequest('/api/ai/voice-question', {
      method: 'POST',
      body: form,
    });
  },
  aiVoiceResponse: (text, languageCode = 'en-IN', speaker = null) =>
    apiRequest('/api/ai/voice-response', {
      method: 'POST',
      json: {
        text,
        language_code: languageCode,
        speaker: speaker || undefined,
      },
      expectBlob: true,
    }),
  listAiConversations: (search = '') => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return apiRequest(`/api/ai/conversations${qs ? `?${qs}` : ''}`);
  },
  getAiConversation: (conversationId) =>
    apiRequest(`/api/ai/conversations/${encodeURIComponent(conversationId)}`),
  deleteAiConversation: (conversationId) =>
    apiRequest(`/api/ai/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
    }),
  getAiSuggestedQuestions: () => apiRequest('/api/ai/suggested-questions'),
  searchFamilyHistory: ({
    query,
    sourceTypes = null,
    year = null,
    familyMemberId = null,
    limit = 12,
  }) =>
    apiRequest('/api/ai/search-family-history', {
      method: 'POST',
      json: {
        query,
        source_types: sourceTypes && sourceTypes.length ? sourceTypes : undefined,
        year: year ? Number(year) : undefined,
        family_member_id: familyMemberId || undefined,
        limit,
      },
    }),
};

