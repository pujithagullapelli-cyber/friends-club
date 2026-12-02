import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Check, LogOut, MessageSquare, Search } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALLOWED_GENRES,
  BLUEPRINT_LIMITS,
  clampString,
  FavoriteGenre,
  formatRelativeTime,
  isRecentlyOnline,
  sanitizeHandle,
  UserPublic,
} from '../types/club';
import { SafeImage } from './SafeImage';

interface MembersViewProps {
  currentUser: UserPublic;
  members: UserPublic[];
  onMessageMember: (member: UserPublic) => void;
}

export const MembersDirectoryView: React.FC<MembersViewProps> = ({
  currentUser,
  members,
  onMessageMember,
}) => {
  const [search, setSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState<'All' | FavoriteGenre>('All');

  const sortedMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...members]
      .filter((m) => {
        if (genreFilter !== 'All' && m.favoriteGenre !== genreFilter) return false;
        if (!q) return true;
        return (
          m.displayName.toLowerCase().includes(q) ||
          m.handle.toLowerCase().includes(q) ||
          m.bio.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aOnline = isRecentlyOnline(a) ? 1 : 0;
        const bOnline = isRecentlyOnline(b) ? 1 : 0;
        if (bOnline !== aOnline) return bOnline - aOnline;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [members, search, genreFilter]);

  const onlineCount = useMemo(
    () => members.filter((m) => isRecentlyOnline(m)).length,
    [members]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-900">Club Members</h2>
          <p className="text-sm text-zinc-500 mt-1">
            <span className="tabular-nums">{members.length}</span> registered ·{' '}
            <span className="tabular-nums">{onlineCount}</span> online now
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-zinc-200/60 rounded-lg overflow-x-auto">
            {(['All', ...ALLOWED_GENRES] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenreFilter(g)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  genreFilter === g
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="relative sm:w-56">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find members..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
            />
          </div>
        </div>
      </div>

      {sortedMembers.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
          <p className="font-display text-lg font-semibold text-zinc-900">No members found</p>
          <p className="text-sm text-zinc-500 mt-1">
            Try clearing your search or selecting All genres.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedMembers.map((member) => {
            const online = isRecentlyOnline(member);
            const isSelf = member.uid === currentUser.uid;
            return (
              <article
                key={member.uid}
                className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <SafeImage
                        src={member.avatarUrl}
                        alt={member.displayName}
                        variant="avatar"
                        fallbackLabel={member.displayName}
                        className="w-12 h-12 rounded-full object-cover border border-zinc-200"
                      />
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-zinc-900 truncate">
                          {member.displayName}
                        </h3>
                        <p className="text-xs text-zinc-500 truncate">
                          @{member.handle} · {member.favoriteGenre}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${
                        online ? 'text-emerald-700' : 'text-zinc-400'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          online ? 'bg-emerald-600' : 'bg-zinc-300'
                        }`}
                      />
                      <span>{online ? 'Online' : formatRelativeTime(member.lastSeenAt)}</span>
                    </span>
                  </div>

                  {member.statusText ? (
                    <p className="text-xs font-medium text-zinc-700 bg-[#FAF9F6] px-3 py-2 rounded-lg">
                      {member.statusText}
                    </p>
                  ) : null}

                  <p className="text-sm text-zinc-600 leading-relaxed line-clamp-2">
                    {member.bio || 'Friends Club member'}
                  </p>
                </div>

                <div className="pt-3 border-t border-zinc-100 flex items-center justify-between">
                  <span className="text-xs text-zinc-400">
                    {isSelf ? 'Your profile' : 'Club member'}
                  </span>
                  {!isSelf ? (
                    <button
                      type="button"
                      onClick={() => onMessageMember(member)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ProfileSettingsViewProps {
  currentUser: UserPublic;
  userEmail: string | null;
  onSignOut: () => void;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  currentUser,
  userEmail,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [handle, setHandle] = useState(currentUser.handle);
  const [favoriteGenre, setFavoriteGenre] = useState<FavoriteGenre>(currentUser.favoriteGenre);
  const [statusText, setStatusText] = useState(currentUser.statusText);
  const [bio, setBio] = useState(currentUser.bio);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = clampString(displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
    const cleanHandle = sanitizeHandle(handle);
    if (!cleanName || saving) return;

    setSaving(true);
    setSavedNotice(false);
    try {
      await updateDoc(doc(db, 'users_public', currentUser.uid), {
        displayName: cleanName,
        handle: cleanHandle,
        favoriteGenre,
        statusText: clampString(statusText, BLUEPRINT_LIMITS.STATUS_MAX),
        bio: clampString(bio, BLUEPRINT_LIMITS.BIO_MAX),
        updatedAt: serverTimestamp(),
      });
      setHandle(cleanHandle);
      setSavedNotice(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users_public/${currentUser.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <SafeImage
            src={currentUser.avatarUrl}
            alt={currentUser.displayName}
            variant="avatar"
            fallbackLabel={currentUser.displayName}
            className="w-16 h-16 rounded-full object-cover border border-zinc-200"
          />
          <div>
            <h2 className="font-display text-2xl font-bold text-zinc-900">
              {currentUser.displayName}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              @{currentUser.handle} · {userEmail || 'Verified member'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-display text-lg font-semibold text-zinc-900">
            Edit Club Profile
          </h3>
          {savedNotice ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <Check className="w-3.5 h-3.5" />
              <span>Profile saved</span>
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Display Name</label>
            <input
              type="text"
              required
              minLength={1}
              maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Handle (letters, numbers, underscore)
            </label>
            <input
              type="text"
              required
              minLength={BLUEPRINT_LIMITS.HANDLE_MIN}
              maxLength={BLUEPRINT_LIMITS.HANDLE_MAX}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Favorite Genre</label>
            <select
              value={favoriteGenre}
              onChange={(e) => setFavoriteGenre(e.target.value as FavoriteGenre)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
            >
              {ALLOWED_GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Status Line</label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.STATUS_MAX}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="e.g., Spinning late-night records"
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">About You</label>
          <textarea
            rows={3}
            maxLength={BLUEPRINT_LIMITS.BIO_MAX}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell friends what movies, music, or games you love..."
            className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32] resize-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !displayName.trim()}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};
