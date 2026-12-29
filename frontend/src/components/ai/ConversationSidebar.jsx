import { useState } from 'react';
import {
  Check,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';

function formatShortDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function ConversationSidebar({
  conversations = [],
  activeId = '',
  searchValue = '',
  onSearchChange,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  loading = false,
  deletingId = '',
  backendSignedIn = false,
  mobileOpen = false,
  onCloseMobile,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  const handleConfirmDelete = async (id) => {
    await onDeleteConversation?.(id);
    setConfirmDeleteId('');
  };

  const sidebarBody = (
    <div className="flex h-full flex-col bg-warm-white">
      <div className="flex items-center justify-between border-b border-beige-border px-4 py-3.5">
        <div>
          <p className="font-serif text-[17px] font-medium text-plum-ink">Conversations</p>
          <p className="text-[11px] text-taupe">Saved family history chats</p>
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-chestnut hover:bg-beige lg:hidden"
            aria-label="Close conversation history"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="space-y-2.5 border-b border-beige-border p-3">
        <button
          type="button"
          onClick={() => {
            onNewConversation?.();
            onCloseMobile?.();
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-lavender px-3.5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-lavender-hover"
        >
          <Plus className="h-4 w-4" />
          New Conversation
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-taupe" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder="Search saved chats…"
            aria-label="Search conversation history"
            className="h-9 w-full rounded-xl border border-beige-border bg-ivory pl-9 pr-8 text-[12px] text-plum-ink placeholder:text-taupe/70 focus:border-lavender focus:bg-warm-white focus:outline-none"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange?.('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-taupe hover:text-plum-ink"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5">
        {!backendSignedIn ? (
          <div className="rounded-xl border border-dashed border-beige-border bg-ivory p-4 text-center">
            <MessageSquare className="mx-auto mb-2 h-5 w-5 text-taupe" />
            <p className="text-[12px] font-medium text-chestnut">No saved conversations yet</p>
            <p className="mt-1 text-[11px] leading-relaxed text-taupe">
              Your recent questions and answers will appear here.
            </p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-[12px] text-taupe">
            <Loader2 className="h-4 w-4 animate-spin text-lavender" />
            Loading history…
          </div>
        ) : conversations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-beige-border bg-ivory p-4 text-center">
            <MessageSquare className="mx-auto mb-2 h-5 w-5 text-taupe" />
            <p className="text-[12px] font-medium text-chestnut">
              {searchValue ? 'No matching chats' : 'No saved chats yet'}
            </p>
            <p className="mt-1 text-[11px] text-taupe">
              {searchValue
                ? 'Try a different keyword.'
                : 'Ask a question about your family to start your first saved conversation.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {conversations.map((conv) => {
              const isActive = conv.id === activeId;
              const isConfirming = confirmDeleteId === conv.id;
              const isDeleting = deletingId === conv.id;
              return (
                <li
                  key={conv.id}
                  className={`group rounded-xl border transition-colors ${
                    isActive
                      ? 'border-lavender-border bg-lavender-soft'
                      : 'border-transparent bg-ivory/70 hover:border-beige-border hover:bg-beige/60'
                  }`}
                >
                  <div className="flex items-start gap-2 p-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation?.(conv.id);
                        onCloseMobile?.();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[13px] font-medium text-plum-ink">
                        {conv.title || 'Family History Chat'}
                      </p>
                      {conv.last_message_preview && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-chestnut">
                          {conv.last_message_preview}
                        </p>
                      )}
                      <div className="mt-1.5 flex items-center gap-2 text-[10px] text-taupe">
                        <span>{conv.message_count || 0} msgs</span>
                        <span>•</span>
                        <span>{formatShortDate(conv.updated_at)}</span>
                      </div>
                    </button>

                    {isConfirming ? (
                      <div className="flex shrink-0 items-center gap-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(conv.id)}
                          disabled={isDeleting}
                          className="rounded-lg bg-[#9E3524] p-1 text-white hover:bg-[#822B1D] disabled:opacity-60"
                          title="Confirm delete"
                          aria-label="Confirm delete conversation"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId('')}
                          className="rounded-lg border border-beige-border bg-warm-white p-1 text-chestnut hover:bg-beige"
                          title="Cancel delete"
                          aria-label="Cancel delete conversation"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(conv.id)}
                        className="shrink-0 rounded-lg p-1 text-taupe opacity-70 transition-opacity hover:bg-[#FBECE9] hover:text-[#9E3524] sm:opacity-0 sm:group-hover:opacity-100"
                        title="Delete conversation"
                        aria-label={`Delete conversation ${conv.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden w-72 shrink-0 overflow-hidden rounded-2xl border border-beige-border shadow-soft lg:block">
        {sidebarBody}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-plum-ink/30 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-80 max-w-[85vw] overflow-hidden border-r border-beige-border shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}

export default ConversationSidebar;
