import { useRef, useState } from 'react';
import type { Friend, Group, ThemeMode } from '../types.ts';
import { isValidUpiVpa, sanitizeDisplayName, sanitizeText } from '../security/validation.ts';
import { Avatar } from '../components/Avatar.tsx';
import {
  CheckIcon,
  DownloadIcon,
  EditIcon,
  MoonIcon,
  SunIcon,
  UploadIcon,
} from '../components/Icons.tsx';

interface SquadTabProps {
  friends: Friend[];
  groups: Group[];
  activeUserId: string;
  theme: ThemeMode;
  isDemoSeeded: boolean;
  onChangeActiveUser: (id: string) => void;
  onAddFriend: (name: string, upiId: string) => void;
  onUpdateFriend: (id: string, name: string, upiId: string) => void;
  onAddGroup: (name: string, emoji: string, memberIds: string[]) => void;
  onToggleGroupSimplify: (groupId: string) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onExportBackup: () => void;
  onImportBackup: (raw: string) => void;
  onClearDemoData: () => void;
  onResetDemoData: () => void;
}

export function SquadTab({
  friends,
  groups,
  activeUserId,
  theme,
  isDemoSeeded,
  onChangeActiveUser,
  onAddFriend,
  onUpdateFriend,
  onAddGroup,
  onToggleGroupSimplify,
  onChangeTheme,
  onExportBackup,
  onImportBackup,
  onClearDemoData,
  onResetDemoData,
}: SquadTabProps) {
  const [newName, setNewName] = useState('');
  const [newUpi, setNewUpi] = useState('');
  const [friendError, setFriendError] = useState('');

  const [editingFriendId, setEditingFriendId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUpi, setEditUpi] = useState('');
  const [editError, setEditError] = useState('');

  const [showGroupForm, setShowGroupForm] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupEmoji, setGroupEmoji] = useState('🍕');
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>(
    friends.map((f) => f.id),
  );
  const [backupMessage, setBackupMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeDisplayName(newName);
    const cleanUpi = newUpi.trim();

    if (!cleanName) {
      setFriendError('Enter a display name.');
      return;
    }
    if (cleanUpi && !isValidUpiVpa(cleanUpi)) {
      setFriendError('Invalid UPI ID format (expected name@bank).');
      return;
    }
    setFriendError('');
    onAddFriend(cleanName, cleanUpi);
    setNewName('');
    setNewUpi('');
  };

  const startEdit = (f: Friend) => {
    setEditingFriendId(f.id);
    setEditName(f.name);
    setEditUpi(f.upiId);
    setEditError('');
  };

  const saveEdit = (id: string) => {
    const cleanName = sanitizeDisplayName(editName);
    const cleanUpi = editUpi.trim();
    if (!cleanName) {
      setEditError('Name required.');
      return;
    }
    if (cleanUpi && !isValidUpiVpa(cleanUpi)) {
      setEditError('Invalid UPI ID (e.g. rahul@okicici).');
      return;
    }
    setEditError('');
    onUpdateFriend(id, cleanName, cleanUpi);
    setEditingFriendId(null);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizeText(groupName, 36);
    if (!clean || groupMemberIds.length === 0) return;
    onAddGroup(clean, groupEmoji || '👥', groupMemberIds);
    setGroupName('');
    setShowGroupForm(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportBackup(text);
      setBackupMessage('Backup restored successfully.');
    } catch (err) {
      setBackupMessage(
        err instanceof Error ? err.message : 'Failed to import backup.',
      );
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Acting As Switcher (Local-First Multi-Friend Identity) */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              Viewing App As
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Determines “Your Share”, “You Owe”, and who logs settlements.
            </p>
          </div>
          <select
            aria-label="Acting as user"
            value={activeUserId}
            onChange={(e) => onChangeActiveUser(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--text-primary)]"
          >
            {friends.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Squad Members & Saved UPI IDs */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <h2 className="mb-3 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
          Squad &amp; UPI Profiles ({friends.length})
        </h2>

        <div className="divide-y divide-[var(--border-hairline)]">
          {friends.map((f) => {
            const isEditing = editingFriendId === f.id;
            return (
              <div key={f.id} className="py-2.5 first:pt-0 last:pb-0">
                {!isEditing ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={f.name} color={f.color} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {f.name}
                          {f.id === activeUserId && (
                            <span className="ml-1.5 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                              You
                            </span>
                          )}
                        </p>
                        <p className="truncate font-mono text-xs text-[var(--text-secondary)]">
                          {f.upiId || 'No UPI ID saved'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEdit(f)}
                      aria-label={`Edit ${f.name}`}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] active:bg-[var(--bg-elevated)]"
                    >
                      <EditIcon size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-xl bg-[var(--bg-elevated)] p-3">
                    <input
                      type="text"
                      placeholder="Name"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                    />
                    <input
                      type="text"
                      placeholder="UPI ID (name@bank)"
                      value={editUpi}
                      onChange={(e) => setEditUpi(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-sm text-[var(--text-primary)]"
                    />
                    {editError && (
                      <p className="text-xs text-[var(--danger)]">{editError}</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(f.id)}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)]"
                      >
                        <CheckIcon size={14} /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFriendId(null)}
                        className="min-h-[40px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs text-[var(--text-secondary)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add New Friend Form */}
        <form
          onSubmit={handleAddFriend}
          className="mt-4 space-y-2 border-t border-[var(--border-hairline)] pt-3"
        >
          <p className="text-xs font-medium text-[var(--text-primary)]">
            Add Friend to Squad
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Friend name (e.g. Rohan)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              placeholder="UPI ID (rohan@okicici)"
              value={newUpi}
              onChange={(e) => setNewUpi(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          {friendError && (
            <p className="text-xs text-[var(--danger)]">{friendError}</p>
          )}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-xl bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)] active:opacity-90"
          >
            + Save Friend
          </button>
        </form>
      </section>

      {/* Groups & Simplify Debts Settings */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            Groups &amp; Trips
          </h2>
          <button
            type="button"
            onClick={() => {
              setGroupMemberIds(friends.map((f) => f.id));
              setShowGroupForm((v) => !v);
            }}
            className="text-xs font-semibold text-[var(--accent)]"
          >
            {showGroupForm ? 'Cancel' : '+ New Group'}
          </button>
        </div>

        <div className="space-y-2.5">
          {groups.map((g) => (
            <div
              key={g.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {g.emoji} {g.name}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {g.memberIds.length} members
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleGroupSimplify(g.id)}
                className={`min-h-[36px] shrink-0 rounded-lg border px-2.5 text-[11px] font-medium ${
                  g.simplifyDebts
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Simplify: {g.simplifyDebts ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}
        </div>

        {showGroupForm && (
          <form onSubmit={handleCreateGroup} className="mt-3 space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={2}
                value={groupEmoji}
                onChange={(e) => setGroupEmoji(e.target.value)}
                aria-label="Group emoji"
                className="min-h-[44px] w-14 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-center text-lg"
              />
              <input
                type="text"
                placeholder="Group name (e.g. Goa Trip)"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {friends.map((f) => {
                const selected = groupMemberIds.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setGroupMemberIds((prev) =>
                        prev.includes(f.id)
                          ? prev.filter((x) => x !== f.id)
                          : [...prev, f.id],
                      )
                    }
                    className={`min-h-[36px] rounded-full border px-3 text-xs font-medium ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)]"
            >
              Create Group
            </button>
          </form>
        )}
      </section>

      {/* Theme + Data Backup */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Appearance
          </span>
          <div className="flex gap-1 rounded-xl bg-[var(--bg-elevated)] p-1">
            {(
              [
                ['light', 'Light', <SunIcon key="s" size={14} />],
                ['dark', 'Dark', <MoonIcon key="m" size={14} />],
              ] as const
            ).map(([mode, label, icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeTheme(mode)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 text-xs font-medium ${
                  theme === mode
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-3">
          <button
            type="button"
            onClick={onExportBackup}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <DownloadIcon size={15} />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <UploadIcon size={15} />
            Restore JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {backupMessage && (
          <p className="text-center text-xs text-[var(--positive)]">{backupMessage}</p>
        )}

        <div className="border-t border-[var(--border-hairline)] pt-2 text-center">
          {isDemoSeeded ? (
            <button
              type="button"
              onClick={onClearDemoData}
              className="min-h-[38px] text-xs font-medium text-[var(--danger)]"
            >
              Clear Demo Data &amp; Start Fresh
            </button>
          ) : (
            <button
              type="button"
              onClick={onResetDemoData}
              className="min-h-[38px] text-xs font-medium text-[var(--text-secondary)]"
            >
              Load Sample Demo Squad
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
