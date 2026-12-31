import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Eye,
  Images,
  PenLine,
  Plus,
  Printer,
} from 'lucide-react';
import { Button } from '../components/Button';
import { SaveDeleteBar } from '../components/SaveDeleteBar';
import { useLanguage } from '../i18n/LanguageContext';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { mapBackendPhoto, mapBackendGalleryItem } from '../components/gallery/galleryUtils';
import { mapBackendMemoryToLocal } from '../utils/memoryMapper';

const SAVED_BOOKS_KEY = 'yaadon_saved_books_v1';

function loadSavedBookIds() {
  try {
    const raw = localStorage.getItem(SAVED_BOOKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapBackendBook(book) {
  return {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle || '',
    coverNote: book.cover_note || '',
    memoryIds: Array.isArray(book.memory_ids) ? book.memory_ids : [],
    photoIds: Array.isArray(book.photo_ids) ? book.photo_ids : [],
    createdAt: book.created_at,
    updatedAt: book.updated_at,
  };
}

function mapBookPatch(patch) {
  const payload = {};
  if (Object.hasOwn(patch, 'title')) payload.title = patch.title;
  if (Object.hasOwn(patch, 'subtitle')) payload.subtitle = patch.subtitle || null;
  if (Object.hasOwn(patch, 'coverNote')) payload.cover_note = patch.coverNote || null;
  if (Object.hasOwn(patch, 'memoryIds')) payload.memory_ids = patch.memoryIds;
  if (Object.hasOwn(patch, 'photoIds')) payload.photo_ids = patch.photoIds;
  return payload;
}

export function MemoryBook({
  books = [],
  memories = [],
  photos = [],
  spaceName,
  onCreateBook,
  onUpdateBook,
  onDeleteBook,
  onToggleMemoryInBook,
  onTogglePhotoInBook,
  onShowToast,
}) {
  const { t } = useLanguage();
  const backendConnected = hasAccessToken();
  const [savedBookIds, setSavedBookIds] = useState(loadSavedBookIds);
  const [backendBooks, setBackendBooks] = useState([]);
  const [backendMemories, setBackendMemories] = useState([]);
  const [backendPhotos, setBackendPhotos] = useState([]);
  const [backendLoading, setBackendLoading] = useState(false);
  const [backendError, setBackendError] = useState('');
  const [saving, setSaving] = useState(false);
  const toggleSavedBook = (bookId) => {
    setSavedBookIds((prev) => {
      const exists = prev.includes(bookId);
      const next = exists ? prev.filter((id) => id !== bookId) : [...prev, bookId];
      try {
        localStorage.setItem(SAVED_BOOKS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      onShowToast?.(exists ? t('common.unsavedNotice') : t('common.savedNotice'));
      return next;
    });
  };
  const [activeId, setActiveId] = useState(books[0]?.id || '');
  const [previewMode, setPreviewMode] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newNote, setNewNote] = useState('');

  useEffect(() => {
    if (!backendConnected) return undefined;
    let active = true;
    const loadBackendData = async () => {
      setBackendLoading(true);
      setBackendError('');
      const [booksResult, memoriesResult, photosResult, galleryResult] = await Promise.all([
        sarvamApi.listMemoryBooks(),
        sarvamApi.listMemories(),
        sarvamApi.listPhotos({ sort: 'newest' }),
        sarvamApi.listGalleryItems(),
      ]);
      if (!active) return;

      if (booksResult.ok && Array.isArray(booksResult.data)) {
        setBackendBooks(booksResult.data.map(mapBackendBook));
      } else {
        setBackendBooks([]);
        setBackendError(booksResult.error || 'Could not load memory books.');
      }
      if (memoriesResult.ok && Array.isArray(memoriesResult.data)) {
        setBackendMemories(memoriesResult.data.map((item) => mapBackendMemoryToLocal(item)));
      } else {
        setBackendError((current) =>
          [current, memoriesResult.error || 'Could not load saved memories.']
            .filter(Boolean)
            .join(' ')
        );
      }

      const mappedPhotos = [];
      if (photosResult.ok && Array.isArray(photosResult.data)) {
        photosResult.data.forEach((item) => {
          const mapped = mapBackendPhoto(item);
          if (mapped) mappedPhotos.push(mapped);
        });
      }
      if (galleryResult.ok && Array.isArray(galleryResult.data)) {
        galleryResult.data.forEach((item) => {
          const mapped = mapBackendGalleryItem(item);
          if (mapped && !mappedPhotos.some((photo) => photo.id === mapped.id)) {
            mappedPhotos.push(mapped);
          }
        });
      }
      if (!photosResult.ok && !galleryResult.ok) {
        setBackendError((current) =>
          [current, photosResult.error || galleryResult.error || 'Could not load family photos.']
            .filter(Boolean)
            .join(' ')
        );
      }
      setBackendPhotos(mappedPhotos);
      setBackendLoading(false);
    };
    loadBackendData();
    return () => {
      active = false;
    };
  }, [backendConnected]);

  const activeBooks = backendConnected ? backendBooks : books;
  const activeMemories = backendConnected ? backendMemories : memories;
  const activePhotos = backendConnected ? backendPhotos : photos;

  const activeBook = useMemo(
    () => activeBooks.find((b) => b.id === activeId) || activeBooks[0] || null,
    [activeBooks, activeId]
  );

  const selectedMemories = useMemo(() => {
    if (!activeBook) return [];
    const ids = new Set(activeBook.memoryIds || []);
    return activeMemories
      .filter((m) => ids.has(m.id))
      .sort((a, b) => (a.year || 0) - (b.year || 0));
  }, [activeBook, activeMemories]);

  const selectedPhotos = useMemo(() => {
    if (!activeBook) return [];
    const ids = new Set(activeBook.photoIds || []);
    return activePhotos
      .filter((p) => ids.has(p.id))
      .sort((a, b) => (a.year || 0) - (b.year || 0));
  }, [activeBook, activePhotos]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const draft = {
      title: newTitle.trim(),
      subtitle: newSubtitle.trim(),
      coverNote: newNote.trim(),
      memoryIds: [],
      photoIds: [],
    };
    let created;
    if (backendConnected) {
      setSaving(true);
      const result = await sarvamApi.createMemoryBook({
        title: draft.title,
        subtitle: draft.subtitle || null,
        cover_note: draft.coverNote || null,
        memory_ids: [],
        photo_ids: [],
      });
      setSaving(false);
      if (!result.ok || !result.data) {
        setBackendError(result.error || 'Could not create this memory book.');
        return;
      }
      created = mapBackendBook(result.data);
      setBackendBooks((current) => [created, ...current]);
      setBackendError('');
    } else {
      created = onCreateBook?.(draft);
    }
    if (created?.id) setActiveId(created.id);
    setNewTitle('');
    setNewSubtitle('');
    setNewNote('');
    setShowNew(false);
    setPreviewMode(false);
  };

  const updateBookDraft = (bookId, patch) => {
    if (!backendConnected) {
      onUpdateBook?.(bookId, patch);
      return;
    }
    setBackendBooks((current) =>
      current.map((book) => (book.id === bookId ? { ...book, ...patch } : book))
    );
  };

  const saveBookPatch = async (bookId, patch) => {
    if (!backendConnected) return;
    setSaving(true);
    const result = await sarvamApi.updateMemoryBook(bookId, mapBookPatch(patch));
    setSaving(false);
    if (!result.ok || !result.data) {
      setBackendError(result.error || 'Could not save this memory book.');
      return;
    }
    const saved = mapBackendBook(result.data);
    setBackendBooks((current) =>
      current.map((book) => (book.id === bookId ? saved : book))
    );
    setBackendError('');
  };

  const updateBookItems = async (bookId, field, itemId) => {
    const book = activeBooks.find((item) => item.id === bookId);
    if (!book) return;
    const currentIds = field === 'memoryIds' ? book.memoryIds || [] : book.photoIds || [];
    const nextIds = currentIds.includes(itemId)
      ? currentIds.filter((id) => id !== itemId)
      : [...currentIds, itemId];
    const patch = { [field]: nextIds };
    if (!backendConnected) {
      (field === 'memoryIds' ? onToggleMemoryInBook : onTogglePhotoInBook)?.(bookId, itemId);
      return;
    }
    await saveBookPatch(bookId, patch);
  };

  const deleteBook = async (bookId) => {
    if (!backendConnected) {
      onDeleteBook?.(bookId);
      setActiveId('');
      return;
    }
    setSaving(true);
    const result = await sarvamApi.deleteMemoryBook(bookId);
    setSaving(false);
    if (!result.ok) {
      setBackendError(result.error || 'Could not delete this memory book.');
      return;
    }
    setBackendBooks((current) => current.filter((book) => book.id !== bookId));
    setActiveId('');
    setBackendError('');
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <p className="text-xs text-sienna font-medium mb-1">Curated keepsakes for future generations</p>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Digital Family Memory Book
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5 max-w-2xl">
            Gather selected family stories and photographs into a quiet, printable heirloom volume.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeBook && (
            <>
              <Button
                variant="outline"
                size="md"
                onClick={() => setPreviewMode((v) => !v)}
              >
                {previewMode ? <PenLine className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {previewMode ? 'Edit Selection' : 'Book Preview'}
              </Button>
              {previewMode && (
                <Button variant="secondary" size="md" onClick={() => window.print()}>
                  <Printer className="w-4 h-4" />
                  Print / Save PDF
                </Button>
              )}
            </>
          )}
          <Button variant="primary" size="md" onClick={() => setShowNew((v) => !v)} disabled={saving || backendLoading}>
            <Plus className="w-4 h-4" />
            New Book
          </Button>
        </div>
      </div>

      {backendError && (
        <p role="alert" className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
          {backendError}
        </p>
      )}
      {backendLoading && (
        <p role="status" className="text-xs text-taupe">
          Loading your family archive…
        </p>
      )}

      {/* Create Form */}
      {showNew && (
        <form onSubmit={handleCreate} className="card-heirloom rounded-3xl p-6 space-y-4 no-print">
          <h2 className="font-serif text-xl text-espresso font-medium">
            Create a Memory Book
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Book title (e.g., Stories from Nani's Courtyard)"
              className="px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            />
            <input
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="Subtitle (e.g., 1962 – 2026)"
              className="px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
            />
          </div>
          <textarea
            rows={2}
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="Opening dedication or note to future generations…"
            className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none resize-none"
          />
          <div className="flex justify-end gap-2">
            <Button variant="subtle" size="sm" onClick={() => setShowNew(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!newTitle.trim() || saving}>
              Create Book
            </Button>
          </div>
        </form>
      )}

      {/* Book Selector Pills */}
      {activeBooks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 no-print">
          {activeBooks.map((book) => (
            <button
              key={book.id}
              type="button"
              onClick={() => setActiveId(book.id)}
              className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                activeBook?.id === book.id
                  ? 'bg-chestnut text-warm-white'
                  : 'bg-parchment text-umber hover:bg-linen hover:text-espresso'
              }`}
            >
              {book.title} ({(book.memoryIds?.length || 0) + (book.photoIds?.length || 0)})
            </button>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!activeBook ? (
        <div className="card-heirloom rounded-3xl py-16 px-6 text-center space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-apricot text-sienna mx-auto flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl text-espresso font-medium">
            Begin your first keepsake book
          </h2>
          <p className="text-sm text-umber max-w-md mx-auto leading-relaxed">
            Combine treasured photographs and spoken family stories into a calm, printable edition for grandchildren and family gatherings.
          </p>
          <Button variant="primary" size="md" onClick={() => setShowNew(true)}>
            <Plus className="w-4 h-4" />
            Create First Memory Book
          </Button>
        </div>
      ) : previewMode ? (
        /* Editorial Printed Book Preview */
        <article className="space-y-10 heritage-fade">
          <div className="card-heirloom rounded-3xl px-8 sm:px-14 py-14 sm:py-20 text-center space-y-4 bg-warm-white">
            <p className="text-xs uppercase tracking-[0.22em] text-sienna">
              {spaceName || 'Yaadon Ka Safar'}
            </p>
            <h2 className="font-serif text-4xl sm:text-5xl text-espresso font-medium leading-tight">
              {activeBook.title}
            </h2>
            {activeBook.subtitle && (
              <p className="font-serif text-lg text-taupe">{activeBook.subtitle}</p>
            )}
            {activeBook.coverNote && (
              <p className="text-sm sm:text-base text-umber max-w-xl mx-auto pt-4 leading-relaxed italic">
                “{activeBook.coverNote}”
              </p>
            )}
          </div>

          {selectedMemories.map((mem, idx) => (
            <section key={mem.id} className="card-heirloom rounded-3xl p-8 sm:p-12 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-taupe tabular-nums">
                <span className="text-sienna font-medium">Chapter {idx + 1}</span>
                <span aria-hidden="true">·</span>
                <span>{mem.date || mem.year}</span>
                {mem.memberName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Told by {mem.memberName}</span>
                  </>
                )}
              </div>
              <h3 className="font-serif text-3xl text-espresso font-medium leading-snug">
                {mem.title}
              </h3>
              <p className="text-sm sm:text-base text-umber leading-relaxed whitespace-pre-wrap">
                {mem.story || mem.transcript || mem.aiSummary || mem.description}
              </p>
            </section>
          ))}

          {selectedPhotos.length > 0 && (
            <section className="space-y-4">
              <h3 className="font-serif text-2xl text-espresso font-medium">
                Collected Photographs
              </h3>
              <div className="grid sm:grid-cols-2 gap-6">
                {selectedPhotos.map((photo) => (
                  <figure key={photo.id} className="card-heirloom rounded-3xl overflow-hidden">
                    {photo.imageUrl && (
                      <img
                        src={photo.imageUrl}
                        alt={photo.title}
                        className="w-full aspect-[4/3] object-cover"
                      />
                    )}
                    <figcaption className="p-5 space-y-1.5">
                      <p className="text-xs text-taupe tabular-nums">
                        {photo.year}
                        {photo.location ? ` · ${photo.location}` : ''}
                      </p>
                      <p className="font-serif text-xl text-espresso">{photo.title}</p>
                      {(photo.story || photo.caption) && (
                        <p className="text-sm text-umber leading-relaxed">
                          {photo.story || photo.caption}
                        </p>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}
        </article>
      ) : (
        /* Curator Mode */
        <div className="space-y-6">
          <div className="card-heirloom rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 flex-1 min-w-[220px]">
                <input
                  type="text"
                  value={activeBook.title}
                  onChange={(e) => updateBookDraft(activeBook.id, { title: e.target.value })}
                  onBlur={() => saveBookPatch(activeBook.id, { title: activeBook.title })}
                  aria-label="Book title"
                  className="font-serif text-2xl text-espresso bg-transparent border-b border-transparent focus:border-sienna outline-none w-full"
                />
                <input
                  type="text"
                  value={activeBook.subtitle || ''}
                  onChange={(e) => updateBookDraft(activeBook.id, { subtitle: e.target.value })}
                  onBlur={() => saveBookPatch(activeBook.id, { subtitle: activeBook.subtitle })}
                  placeholder="Add subtitle or years…"
                  className="text-sm text-taupe bg-transparent border-b border-transparent focus:border-sienna outline-none w-full"
                />
              </div>
              <SaveDeleteBar
                saved={savedBookIds.includes(activeBook.id)}
                onSave={() => toggleSavedBook(activeBook.id)}
                onDelete={() => deleteBook(activeBook.id)}
              />
            </div>
            <textarea
              rows={2}
              value={activeBook.coverNote || ''}
              onChange={(e) => updateBookDraft(activeBook.id, { coverNote: e.target.value })}
              onBlur={() => saveBookPatch(activeBook.id, { coverNote: activeBook.coverNote })}
              placeholder="Write a warm dedication for the opening page…"
              className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-border text-sm text-espresso focus:border-sienna outline-none resize-none"
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Pick Stories */}
            <div className="card-heirloom rounded-3xl p-6 space-y-4">
              <h3 className="font-serif text-xl text-espresso font-medium flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-sienna" />
                Include Stories ({selectedMemories.length} selected)
              </h3>
              {activeMemories.length === 0 ? (
                <p className="text-xs text-taupe">
                  No memories saved yet.{' '}
                  <Link to="/record" className="text-sienna hover:underline">
                    Record your first memory
                  </Link>
                  .
                </p>
              ) : (
                <ul className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {activeMemories.map((mem) => {
                    const included = (activeBook.memoryIds || []).includes(mem.id);
                    return (
                      <li key={mem.id}>
                        <button
                          type="button"
                          onClick={() => updateBookItems(activeBook.id, 'memoryIds', mem.id)}
                          className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                            included
                              ? 'bg-apricot/60 border-sienna/60 text-espresso'
                              : 'bg-cream border-sand-border text-umber hover:border-sand-strong'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-espresso truncate">{mem.title}</p>
                            <p className="text-xs text-taupe tabular-nums truncate">
                              {mem.year}
                              {mem.memberName ? ` · ${mem.memberName}` : ''}
                            </p>
                          </div>
                          {included && <Check className="w-4 h-4 text-sienna shrink-0" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Pick Photos */}
            <div className="card-heirloom rounded-3xl p-6 space-y-4">
              <h3 className="font-serif text-xl text-espresso font-medium flex items-center gap-2">
                <Images className="w-4 h-4 text-sienna" />
                Include Photographs ({selectedPhotos.length} selected)
              </h3>
              {activePhotos.length === 0 ? (
                <p className="text-xs text-taupe">
                  No photographs saved yet.{' '}
                  <Link to="/gallery" className="text-sienna hover:underline">
                    Add family photo stories
                  </Link>
                  .
                </p>
              ) : (
                <ul className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {activePhotos.map((photo) => {
                    const included = (activeBook.photoIds || []).includes(photo.id);
                    return (
                      <li key={photo.id}>
                        <button
                          type="button"
                          onClick={() => updateBookItems(activeBook.id, 'photoIds', photo.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                            included
                              ? 'bg-apricot/60 border-sienna/60 text-espresso'
                              : 'bg-cream border-sand-border text-umber hover:border-sand-strong'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {photo.imageUrl ? (
                              <img
                                src={photo.imageUrl}
                                alt={photo.title}
                                className="h-10 w-10 rounded-lg object-cover border border-sand-border shrink-0"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded-lg bg-parchment shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-espresso truncate">
                                {photo.title}
                              </p>
                              <p className="text-xs text-taupe tabular-nums truncate">
                                {photo.year}
                                {photo.memberName ? ` · ${photo.memberName}` : ''}
                              </p>
                            </div>
                          </div>
                          {included && <Check className="w-4 h-4 text-sienna shrink-0" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MemoryBook;
