import { useMemo, useState } from 'react';
import { Check, FolderHeart, Loader2, Trash2, X } from 'lucide-react';
import { ALBUM_PRESETS, isPdfFile, photoBelongsToAlbum } from './galleryUtils';

export function AlbumManagerModal({
  album = null,
  photos = [],
  onClose,
  onSaveAlbum,
  onDeleteAlbum,
}) {
  const isEditing = Boolean(album);
  const [name, setName] = useState(album?.name || '');
  const [description, setDescription] = useState(album?.description || '');
  const [category, setCategory] = useState(album?.category || '');
  const initialSelected = useMemo(() => {
    if (!album) return [];
    const set = new Set(album.photoIds || []);
    photos.forEach((p) => {
      if (photoBelongsToAlbum(p, album.id)) set.add(p.id);
    });
    return Array.from(set);
  }, [album, photos]);

  const [selectedIds, setSelectedIds] = useState(initialSelected);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const togglePhoto = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const applyPreset = (preset) => {
    setName(preset.name);
    setDescription(preset.description);
    setCategory(preset.category);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('Album name must be at least 2 characters.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSaveAlbum({
        album,
        name: cleanName,
        description: description.trim(),
        category: category.trim(),
        selectedPhotoIds: selectedIds,
        initialPhotoIds: initialSelected,
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save album.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!album) return;
    setSaving(true);
    try {
      await onDeleteAlbum(album);
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not delete album.');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-plum-ink/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Manage Album' : 'Create Family Album'}
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-beige-border bg-ivory p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-beige text-plum-ink transition hover:bg-lavender-soft"
          aria-label="Close album dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-lavender-border bg-lavender-soft text-lavender">
            <FolderHeart className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-serif text-2xl font-semibold text-plum-ink">
              {isEditing ? 'Manage Album' : 'Create Family Album'}
            </h2>
            <p className="text-xs text-taupe">
              Group photographs across Childhood, Grandparents, Weddings, Festivals, or Trips.
            </p>
          </div>
        </div>

        {!isEditing && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {ALBUM_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => applyPreset(preset)}
                className="rounded-full border border-lavender-border bg-lavender-soft px-3 py-1 text-[11px] font-medium text-lavender transition hover:bg-lavender hover:text-white"
              >
                + {preset.name}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-chestnut">Album Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Grandparents' Golden Years"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-chestnut">Theme / Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Weddings, Festivals"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-chestnut">Short Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note for this collection"
                className="w-full rounded-xl border border-beige-border bg-warm-white px-3.5 py-2.5 text-sm text-plum-ink placeholder:text-taupe/70 focus:border-lavender focus:outline-none"
              />
            </div>
          </div>

          {/* Add / remove photos */}
          {photos.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-chestnut">
                  Photographs in this album ({selectedIds.length} selected)
                </label>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[11px] font-medium text-lavender hover:underline"
                  >
                    Clear selection
                  </button>
                )}
              </div>
              <div className="grid max-h-56 grid-cols-3 gap-2.5 overflow-y-auto rounded-2xl border border-beige-border bg-warm-white p-3 sm:grid-cols-4">
                {photos.map((photo) => {
                  const selected = selectedIds.includes(photo.id);
                  const isDoc = isPdfFile(photo);
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => togglePhoto(photo.id)}
                      className={`group relative overflow-hidden rounded-xl border-2 text-left transition ${
                        selected
                          ? 'border-lavender ring-2 ring-lavender/20'
                          : 'border-transparent hover:border-beige-border'
                      }`}
                    >
                      <div className="aspect-square bg-beige">
                        {isDoc ? (
                          <div className="flex h-full w-full items-center justify-center p-2 text-center text-[10px] font-medium text-chestnut">
                            {photo.title}
                          </div>
                        ) : (
                          <img
                            src={photo.restoredImageUrl || photo.imageUrl}
                            alt={photo.title}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <span
                        className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border text-white transition ${
                          selected
                            ? 'border-lavender bg-lavender'
                            : 'border-white/80 bg-black/30 opacity-70 group-hover:opacity-100'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3" />}
                      </span>
                      <p className="truncate bg-warm-white px-1.5 py-1 text-[10px] text-plum-ink">
                        {photo.title}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-[#FDF0EC] px-3.5 py-2 text-xs text-[#9C4221]">{error}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-beige-border pt-4">
            {isEditing ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#9C4221]">Delete this album? Photos stay safe.</span>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={saving}
                    className="rounded-xl bg-[#B44332] px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-xl border border-beige-border bg-white px-3 py-1.5 text-xs text-plum-ink"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#A13B2A] transition hover:bg-[#FDF0EC]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Album
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-beige-border bg-warm-white px-4 py-2 text-xs font-medium text-plum-ink hover:bg-beige"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-lavender px-5 py-2 text-xs font-medium text-white transition hover:bg-lavender-hover disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Album'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
