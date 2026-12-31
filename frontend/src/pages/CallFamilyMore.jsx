import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Users,
} from 'lucide-react';
import { Button } from '../components/Button';
import { Link } from 'react-router-dom';
import { SaveDeleteBar } from '../components/SaveDeleteBar';
import { useLanguage } from '../i18n/LanguageContext';
import { hasAccessToken, sarvamApi } from '../services/sarvamApi';
import { mapApiMemberToUi } from '../components/family/familyTreeUtils';

const SAVED_REMINDERS_KEY = 'yaadon_saved_reminders_v1';

function loadSavedReminderIds() {
  try {
    const raw = localStorage.getItem(SAVED_REMINDERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const REMINDER_TYPES = [
  { id: 'call', label: 'Call Reminder' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'anniversary', label: 'Anniversary' },
  { id: 'reunion', label: 'Reunion / Gathering' },
  { id: 'update', label: 'Family Update' },
];

const CALL_PROMPTS = [
  'Ask what festival tradition from their childhood they miss most.',
  'Ask them to describe the very first home they remember living in.',
  'Ask who in the family always made everyone laugh at gatherings.',
  'Ask about one old photograph they wish younger relatives understood.',
  'Ask what advice they would share with their grandchildren twenty years from now.',
];

function sanitizePhone(phone) {
  return String(phone || '').replace(/[^\d+]/g, '');
}

function getDaysUntilBirthday(birthDateStr) {
  if (!birthDateStr) return null;
  const parts = birthDateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [, month, day] = parts;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let next = new Date(today.getFullYear(), month - 1, day);
  if (next < today) next = new Date(today.getFullYear() + 1, month - 1, day);
  return Math.round((next - today) / (1000 * 60 * 60 * 24));
}

function getDaysUntil(dateStr, recurringYearly = false) {
  if (!dateStr) return 9999;
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 9999;
  const [yr, month, day] = parts;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let target = new Date(recurringYearly ? today.getFullYear() : yr, month - 1, day);
  if (recurringYearly && target < today) {
    target = new Date(today.getFullYear() + 1, month - 1, day);
  }
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function formatDayBadge(days) {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 0) return `${Math.abs(days)}d ago`;
  return `In ${days} days`;
}

function mapBackendReminder(reminder, members) {
  const member = members.find((item) => item.id === reminder.family_member_id);
  return {
    id: reminder.id,
    title: reminder.title,
    reminderType: reminder.reminder_type,
    reminderDate: reminder.reminder_date,
    familyMemberId: reminder.family_member_id || '',
    memberName: member?.name || '',
    recurringYearly: Boolean(reminder.recurring_yearly),
    notes: reminder.notes || '',
    isCompleted: Boolean(reminder.is_completed),
  };
}

export function CallFamilyMore({
  members = [],
  reminders = [],
  memories = [],
  photos = [],
  onAddReminder,
  onToggleReminderDone,
  onDeleteReminder,
  onShowToast,
}) {
  const { t } = useLanguage();
  const backendConnected = hasAccessToken();
  const [savedReminderIds, setSavedReminderIds] = useState(loadSavedReminderIds);
  const [backendMembers, setBackendMembers] = useState([]);
  const [backendReminders, setBackendReminders] = useState([]);
  const [backendLoading, setBackendLoading] = useState(false);
  const [backendError, setBackendError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyReminderId, setBusyReminderId] = useState('');
  const toggleSavedReminder = (remId) => {
    setSavedReminderIds((prev) => {
      const exists = prev.includes(remId);
      const next = exists ? prev.filter((id) => id !== remId) : [...prev, remId];
      try {
        localStorage.setItem(SAVED_REMINDERS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      onShowToast?.(exists ? t('common.unsavedNotice') : t('common.savedNotice'));
      return next;
    });
  };
  const [title, setTitle] = useState('');
  const [type, setType] = useState('call');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [memberId, setMemberId] = useState('');
  const [recurringYearly, setRecurringYearly] = useState(false);
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState('all'); // all | upcoming | completed
  const [error, setError] = useState('');

  useEffect(() => {
    if (!backendConnected) return undefined;
    let active = true;
    const loadBackendData = async () => {
      setBackendLoading(true);
      setBackendError('');
      const [remindersResult, treeResult] = await Promise.all([
        sarvamApi.listReminders(),
        sarvamApi.getFamilyTreeV2(),
      ]);
      if (!active) return;

      const apiMembers = treeResult.ok && Array.isArray(treeResult.data?.members)
        ? treeResult.data.members.map(mapApiMemberToUi)
        : [];
      setBackendMembers(apiMembers);
      if (!remindersResult.ok || !Array.isArray(remindersResult.data)) {
        setBackendReminders([]);
        setBackendError(remindersResult.error || 'Could not load family reminders.');
      } else {
        setBackendReminders(
          remindersResult.data.map((item) => mapBackendReminder(item, apiMembers))
        );
      }
      if (!treeResult.ok) {
        setBackendError((current) =>
          [current, treeResult.error || 'Could not load family members.'].filter(Boolean).join(' ')
        );
      }
      setBackendLoading(false);
    };
    loadBackendData();
    return () => {
      active = false;
    };
  }, [backendConnected]);

  const activeMembers = backendConnected ? backendMembers : members;
  const activeReminders = backendConnected ? backendReminders : reminders;

  const upcomingBirthdays = useMemo(() => {
    return activeMembers
      .map((m) => {
        const days = getDaysUntilBirthday(m.birthDate);
        return days !== null ? { member: m, days } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.days - b.days)
      .slice(0, 6);
  }, [activeMembers]);

  const sortedReminders = useMemo(() => {
    return activeReminders
      .filter((r) => {
        if (filter === 'upcoming') return !r.isCompleted;
        if (filter === 'completed') return r.isCompleted;
        return true;
      })
      .map((r) => ({ ...r, days: getDaysUntil(r.reminderDate, r.recurringYearly) }))
      .sort((a, b) => {
        if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
        return a.days - b.days;
      });
  }, [activeReminders, filter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError('Add a short title for this reminder or family update.');
      return;
    }
    setError('');
    const chosenMember = activeMembers.find((m) => m.id === memberId);
    const reminder = {
      title: title.trim(),
      reminderType: type,
      reminderDate: date,
      familyMemberId: chosenMember?.id || '',
      memberName: chosenMember?.name || '',
      recurringYearly: recurringYearly || type === 'birthday' || type === 'anniversary',
      notes: notes.trim(),
    };
    if (backendConnected) {
      setSaving(true);
      const result = await sarvamApi.createReminder({
        title: reminder.title,
        reminder_type: reminder.reminderType,
        reminder_date: reminder.reminderDate,
        family_member_id: reminder.familyMemberId || null,
        recurring_yearly: reminder.recurringYearly,
        notes: reminder.notes || null,
      });
      setSaving(false);
      if (!result.ok || !result.data) {
        setError(result.error || 'Could not save this reminder.');
        return;
      }
      setBackendReminders((current) => [
        mapBackendReminder(result.data, activeMembers),
        ...current,
      ]);
    } else {
      onAddReminder?.(reminder);
    }
    setTitle('');
    setNotes('');
    setMemberId('');
    setRecurringYearly(false);
  };

  const handleToggleReminderDone = async (reminder) => {
    if (!backendConnected) {
      onToggleReminderDone?.(reminder.id);
      return;
    }
    setBusyReminderId(reminder.id);
    const result = await sarvamApi.updateReminder(reminder.id, {
      is_completed: !reminder.isCompleted,
    });
    setBusyReminderId('');
    if (!result.ok || !result.data) {
      setBackendError(result.error || 'Could not update this reminder.');
      return;
    }
    setBackendReminders((current) =>
      current.map((item) =>
        item.id === reminder.id
          ? mapBackendReminder(result.data, activeMembers)
          : item
      )
    );
  };

  const handleDeleteReminder = async (reminderId) => {
    if (!backendConnected) {
      onDeleteReminder?.(reminderId);
      return;
    }
    setBusyReminderId(reminderId);
    const result = await sarvamApi.deleteReminder(reminderId);
    setBusyReminderId('');
    if (!result.ok) {
      setBackendError(result.error || 'Could not delete this reminder.');
      return;
    }
    setBackendReminders((current) => current.filter((item) => item.id !== reminderId));
  };

  const recentShared = useMemo(() => memories.slice(0, 3), [memories]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-sienna font-medium mb-1">Stay close across distance & generations</p>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Call Family More
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5 max-w-2xl">
            Keep birthdays, anniversaries, call reminders, and family reunions in one calm place—so calling grandparents and relatives never slips past a busy week.
          </p>
        </div>

        <Button to="/record" variant="primary" size="md">
          <MessageCircle className="w-4 h-4" />
          Record a Call Story
        </Button>
      </div>

      {/* Main Split */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Reminder + Reminders List */}
        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleSubmit} className="card-heirloom rounded-3xl p-6 space-y-4">
            <h2 className="font-serif text-xl text-espresso font-medium flex items-center gap-2">
              <Plus className="w-4 h-4 text-sienna" />
              Add Reminder or Family Update
            </h2>

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Sunday evening call with Dadi"
                className="sm:col-span-2 w-full px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              />

              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                aria-label="Reminder type"
                className="px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              >
                {REMINDER_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso tabular-nums focus:border-sienna outline-none"
              />

              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                aria-label="Related family member"
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none"
              >
                <option value="">Link to a family member (optional)</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.relation})
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note—like what story to ask about or reunion details…"
              className="w-full px-3.5 py-2 rounded-xl bg-cream border border-sand-strong text-sm text-espresso focus:border-sienna outline-none resize-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-umber cursor-pointer">
                <input
                  type="checkbox"
                  checked={recurringYearly || type === 'birthday' || type === 'anniversary'}
                  onChange={(e) => setRecurringYearly(e.target.checked)}
                  className="accent-sienna"
                />
                Repeat every year
              </label>

              <Button type="submit" variant="secondary" size="sm" disabled={saving || backendLoading}>
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Reminder
              </Button>
            </div>

            {error && <p className="text-xs text-[#9E3524]">{error}</p>}
          </form>

          {/* Saved Reminders */}
          <div className="card-heirloom rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-xl text-espresso font-medium">
                Family Calendar & Updates
              </h2>
              <div className="inline-flex p-1 rounded-xl bg-parchment border border-sand-border">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'completed', label: 'Done' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      filter === tab.id ? 'bg-warm-white text-espresso shadow-xs' : 'text-umber'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {backendError && (
              <p role="alert" className="text-xs text-[#9E3524] bg-[#FBECE9] border border-[#EBC6BF] rounded-xl px-3.5 py-2.5">
                {backendError}
              </p>
            )}
            {backendLoading && (
              <p role="status" className="inline-flex items-center gap-2 text-xs text-taupe">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading family reminders…
              </p>
            )}

            {sortedReminders.length === 0 ? (
              <p className="text-sm text-taupe py-6 text-center">
                No reminders saved here yet. Add a call check-in, anniversary, or family reunion above.
              </p>
            ) : (
              <ul className="space-y-3">
                {sortedReminders.map((rem) => {
                  const linkedMember = activeMembers.find((m) => m.id === rem.familyMemberId);
                  const cleanPhone = sanitizePhone(linkedMember?.phone);
                  const typeLabel =
                    REMINDER_TYPES.find((t) => t.id === rem.reminderType)?.label || rem.reminderType;

                  return (
                    <li
                      key={rem.id}
                      className={`rounded-2xl border p-4 flex items-start justify-between gap-3 transition-opacity ${
                        rem.isCompleted
                          ? 'bg-parchment/40 border-sand-border/70 opacity-65'
                          : 'bg-cream border-sand-border'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={rem.isCompleted}
                          disabled={busyReminderId === rem.id}
                          onChange={() => handleToggleReminderDone(rem)}
                          aria-label={`Mark ${rem.title} complete`}
                          className="mt-1 accent-sienna cursor-pointer"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-taupe">
                            <span className="text-sienna font-medium">{typeLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{rem.reminderDate}</span>
                            {!rem.isCompleted && rem.days !== 9999 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-espresso tabular-nums">
                                  {formatDayBadge(rem.days)}
                                </span>
                              </>
                            )}
                          </div>
                          <p
                            className={`text-sm font-medium text-espresso ${
                              rem.isCompleted ? 'line-through' : ''
                            }`}
                          >
                            {rem.title}
                          </p>
                          {(rem.memberName || rem.notes) && (
                            <p className="text-xs text-umber leading-relaxed">
                              {[rem.memberName, rem.notes].filter(Boolean).join(' — ')}
                            </p>
                          )}
                          {cleanPhone && !rem.isCompleted && (
                            <a
                              href={`tel:${cleanPhone}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-sienna hover:underline pt-0.5"
                            >
                              <Phone className="w-3 h-3" />
                              Call {linkedMember.name.split(' ')[0]}
                            </a>
                          )}
                        </div>
                      </div>

                      <SaveDeleteBar
                        compact
                        saved={savedReminderIds.includes(rem.id)}
                        onSave={() => toggleSavedReminder(rem.id)}
                        onDelete={() => handleDeleteReminder(rem.id)}
                        className="shrink-0 self-start"
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Upcoming Birthdays, Prompts & Shared Memories */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Upcoming Birthdays from Family Tree */}
          <div className="card-heirloom rounded-3xl p-6 space-y-4">
            <h2 className="font-serif text-xl text-espresso font-medium flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sienna" />
              Upcoming Birthdays
            </h2>
            {upcomingBirthdays.length === 0 ? (
              <div className="space-y-2.5 text-xs text-taupe">
                <p>
                  Add full dates of birth to members in your{' '}
                  <Link to="/members" className="text-sienna font-medium hover:underline">
                    Family Tree
                  </Link>{' '}
                  to see birthday reminders automatically.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {upcomingBirthdays.map(({ member, days }) => {
                  const cleanPhone = sanitizePhone(member.phone);
                  return (
                    <li
                      key={member.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-parchment/70 border border-sand-border px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-espresso truncate">{member.name}</p>
                        <p className="text-xs text-taupe truncate">
                          {member.relation} · {formatDayBadge(days)}
                        </p>
                      </div>
                      {cleanPhone ? (
                        <a
                          href={`tel:${cleanPhone}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-warm-white border border-sand-strong text-xs font-medium text-sienna hover:bg-apricot transition-colors shrink-0"
                        >
                          <Phone className="w-3 h-3" />
                          Call
                        </a>
                      ) : (
                        <Link
                          to={`/record?member=${encodeURIComponent(member.id)}`}
                          className="text-xs font-medium text-chestnut hover:text-sienna shrink-0"
                        >
                          Record
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Conversation Starters */}
          <div className="card-heirloom rounded-3xl p-6 space-y-3">
            <h2 className="font-serif text-xl text-espresso font-medium flex items-center gap-2">
              <Heart className="w-4 h-4 text-sienna" />
              Next Call Conversation Ideas
            </h2>
            <p className="text-xs text-taupe">
              Gentle questions to help younger generations learn their family roots.
            </p>
            <ul className="space-y-2 pt-1">
              {CALL_PROMPTS.map((prompt) => (
                <li
                  key={prompt}
                  className="text-xs text-umber leading-relaxed rounded-xl bg-cream border border-sand-border px-3.5 py-2.5"
                >
                  {prompt}
                </li>
              ))}
            </ul>
          </div>

          {/* Recent Shared Moments */}
          <div className="card-heirloom rounded-3xl p-6 space-y-3">
            <h2 className="font-serif text-xl text-espresso font-medium flex items-center gap-2">
              <Users className="w-4 h-4 text-sienna" />
              Family Snapshot
            </h2>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-parchment/70 border border-sand-border p-3">
                <p className="font-serif text-xl text-espresso tabular-nums">{activeMembers.length}</p>
                <p className="text-[11px] text-taupe">Members</p>
              </div>
              <div className="rounded-xl bg-parchment/70 border border-sand-border p-3">
                <p className="font-serif text-xl text-espresso tabular-nums">{memories.length}</p>
                <p className="text-[11px] text-taupe">Stories</p>
              </div>
              <div className="rounded-xl bg-parchment/70 border border-sand-border p-3">
                <p className="font-serif text-xl text-espresso tabular-nums">{photos.length}</p>
                <p className="text-[11px] text-taupe">Photos</p>
              </div>
            </div>
            {recentShared.length > 0 && (
              <div className="pt-2 space-y-2 border-t border-sand-border/80">
                <p className="text-xs font-medium text-taupe">Recently shared memories</p>
                {recentShared.map((m) => (
                  <Link
                    key={m.id}
                    to={`/memories/${m.id}`}
                    className="flex items-center justify-between gap-2 text-xs text-chestnut hover:text-sienna"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <BookOpen className="w-3 h-3 shrink-0" />
                      {m.title}
                    </span>
                    <span className="text-taupe tabular-nums shrink-0">{m.year}</span>
                  </Link>
                ))}
              </div>
            )}
            <Link
              to="/gallery"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sienna hover:underline pt-1"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Browse Family Photo Stories
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default CallFamilyMore;
