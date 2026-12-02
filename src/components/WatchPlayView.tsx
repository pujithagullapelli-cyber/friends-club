import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ArrowUp, CheckCircle2, Film, Gamepad2, ListVideo, Music, Play, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALLOWED_PICK_TYPES,
  BLUEPRINT_LIMITS,
  CLUB_IMAGES,
  clampString,
  EntertainmentPick,
  formatRelativeTime,
  generateSafeId,
  PickType,
  tsToMillis,
  UserPublic,
} from '../types/club';
import { SafeImage } from './SafeImage';

interface WatchPlayViewProps {
  currentUser: UserPublic;
  onJumpToChat: () => void;
}

interface PickRowProps {
  pick: EntertainmentPick;
  currentUserId: string;
  onStatusChange: (pick: EntertainmentPick, next: 'playing' | 'completed') => void;
  onDelete: (pickId: string) => void;
}

const PickRow: React.FC<PickRowProps> = ({
  pick,
  currentUserId,
  onStatusChange,
  onDelete,
}) => {
  const [votedByMe, setVotedByMe] = useState(false);
  const [voteBusy, setVoteBusy] = useState(false);

  useEffect(() => {
    const votePath = `entertainment_picks/${pick.id}/votes/${currentUserId}`;
    const unsub = onSnapshot(
      doc(db, votePath),
      (snap) => setVotedByMe(snap.exists()),
      (error) => handleFirestoreError(error, OperationType.GET, votePath)
    );
    return () => unsub();
  }, [pick.id, currentUserId]);

  const handleToggleVote = async () => {
    if (voteBusy || pick.status === 'completed') return;
    setVoteBusy(true);
    const batch = writeBatch(db);
    const pickRef = doc(db, 'entertainment_picks', pick.id);
    const voteRef = doc(db, 'entertainment_picks', pick.id, 'votes', currentUserId);

    try {
      if (votedByMe) {
        if (pick.votesCount > 0) {
          batch.delete(voteRef);
          batch.update(pickRef, {
            votesCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        }
      } else {
        batch.set(voteRef, {
          userId: currentUserId,
          pickId: pick.id,
          createdAt: serverTimestamp(),
        });
        batch.update(pickRef, {
          votesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `entertainment_picks/${pick.id}/votes/${currentUserId}`
      );
    } finally {
      setVoteBusy(false);
    }
  };

  const TypeIcon =
    pick.type === 'Movie'
      ? Film
      : pick.type === 'Music'
        ? Music
        : pick.type === 'Game'
          ? Gamepad2
          : ListVideo;

  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-4 min-w-0">
        <button
          type="button"
          onClick={() => void handleToggleVote()}
          disabled={voteBusy || pick.status === 'completed'}
          className={`w-12 h-14 rounded-lg border flex flex-col items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
            votedByMe
              ? 'bg-[#E14B32]/10 border-[#E14B32] text-[#B9321C]'
              : 'bg-[#FAF9F6] border-zinc-200 text-zinc-700 hover:border-zinc-300'
          }`}
          aria-label={votedByMe ? 'Remove vote' : 'Vote for pick'}
        >
          <ArrowUp className="w-4 h-4" />
          <span className="text-xs font-mono font-semibold tabular-nums mt-0.5">
            {pick.votesCount}
          </span>
        </button>

        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <TypeIcon className="w-4 h-4 text-zinc-400 shrink-0" />
            <h3 className="font-display text-base font-semibold text-zinc-900 truncate">
              {pick.title}
            </h3>
          </div>
          <p className="text-xs text-zinc-500">
            {pick.type} · {pick.creatorOrHost} · Suggested by {pick.authorName} ·{' '}
            {formatRelativeTime(pick.createdAt)}
          </p>
          {pick.note ? (
            <p className="text-sm text-zinc-700 leading-relaxed pt-0.5">{pick.note}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
        <span
          className={`text-xs font-medium ${
            pick.status === 'playing'
              ? 'text-emerald-700'
              : pick.status === 'completed'
                ? 'text-zinc-400'
                : 'text-amber-700'
          }`}
        >
          {pick.status === 'playing'
            ? 'Playing Now'
            : pick.status === 'completed'
              ? 'Completed'
              : 'Queued'}
        </span>

        {pick.status === 'queued' ? (
          <button
            type="button"
            onClick={() => onStatusChange(pick, 'playing')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Start Playing</span>
          </button>
        ) : pick.status === 'playing' ? (
          <button
            type="button"
            onClick={() => onStatusChange(pick, 'completed')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Mark Completed</span>
          </button>
        ) : null}

        {pick.authorId === currentUserId ? (
          <button
            type="button"
            onClick={() => onDelete(pick.id)}
            className="p-2 text-zinc-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            aria-label="Remove pick"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ) : null}
      </div>
    </div>
  );
};

export const WatchPlayView: React.FC<WatchPlayViewProps> = ({ currentUser, onJumpToChat }) => {
  const [picks, setPicks] = useState<EntertainmentPick[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'All' | PickType>('All');

  const [title, setTitle] = useState('');
  const [creatorOrHost, setCreatorOrHost] = useState('');
  const [type, setType] = useState<PickType>('Movie');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(
      collection(db, 'entertainment_picks'),
      where('visibility', '==', 'public'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const orderRank = { playing: 0, queued: 1, completed: 2 };
        const list = snap.docs
          .map((d) => d.data() as EntertainmentPick)
          .sort((a, b) => {
            const rankDiff = orderRank[a.status] - orderRank[b.status];
            if (rankDiff !== 0) return rankDiff;
            if (b.votesCount !== a.votesCount) return b.votesCount - a.votesCount;
            return tsToMillis(b.createdAt) - tsToMillis(a.createdAt);
          });
        setPicks(list);
        setLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'entertainment_picks')
    );
    return () => unsub();
  }, []);

  const activeStagePick = useMemo(
    () => picks.find((p) => p.status === 'playing') ?? picks.find((p) => p.status === 'queued') ?? null,
    [picks]
  );

  const filteredPicks = useMemo(() => {
    if (typeFilter === 'All') return picks;
    return picks.filter((p) => p.type === typeFilter);
  }, [picks, typeFilter]);

  const handleAddPick = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = clampString(title, BLUEPRINT_LIMITS.PICK_TITLE_MAX);
    const cleanCreator = clampString(creatorOrHost, BLUEPRINT_LIMITS.PICK_CREATOR_MAX);
    if (cleanTitle.length < BLUEPRINT_LIMITS.PICK_TITLE_MIN || !cleanCreator || submitting) return;

    setSubmitting(true);
    const pickId = generateSafeId('pick');
    try {
      await setDoc(doc(db, 'entertainment_picks', pickId), {
        id: pickId,
        authorId: currentUser.uid,
        authorName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        title: cleanTitle,
        creatorOrHost: cleanCreator,
        type,
        note: clampString(note, BLUEPRINT_LIMITS.PICK_NOTE_MAX),
        votesCount: 0,
        status: 'queued',
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setCreatorOrHost('');
      setNote('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `entertainment_picks/${pickId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (pick: EntertainmentPick, next: 'playing' | 'completed') => {
    if (pick.status === 'completed') return;
    try {
      await updateDoc(doc(db, 'entertainment_picks', pick.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `entertainment_picks/${pick.id}`);
    }
  };

  const handleDeletePick = async (pickId: string) => {
    try {
      await deleteDoc(doc(db, 'entertainment_picks', pickId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `entertainment_picks/${pickId}`);
    }
  };

  return (
    <div className="space-y-8">
      {/* Stage Spotlight Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-500">
              Watch &amp; Play Lounge · Shared Club Queue
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
              {activeStagePick ? activeStagePick.title : 'Queue tonight’s screening, album, or game'}
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {activeStagePick
                ? `${activeStagePick.type} · ${activeStagePick.creatorOrHost} · ${
                    activeStagePick.status === 'playing' ? 'Currently Playing' : 'Top Voted Next'
                  } · ${activeStagePick.votesCount} votes`
                : 'Members suggest movies, vinyl sessions, and co-op games below. Upvote favorites to move them to the top of tonight’s lineup.'}
            </p>
            {activeStagePick?.note ? (
              <p className="text-sm text-zinc-700 pt-1">{activeStagePick.note}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={onJumpToChat}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Open Watch Party Chat
            </button>
            <span className="text-xs text-zinc-500 tabular-nums">
              {picks.filter((p) => p.status !== 'completed').length} active items in queue
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="h-full min-h-[220px] rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100 relative">
            <SafeImage
              src={
                activeStagePick?.type === 'Music'
                  ? CLUB_IMAGES.musicSession
                  : activeStagePick?.type === 'Game'
                    ? CLUB_IMAGES.gameNight
                    : CLUB_IMAGES.cinemaNight
              }
              alt="Friends Club entertainment stage atmosphere"
              className="w-full h-full object-cover"
              icon="cinema"
              fallbackLabel="Watch & Play Stage"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4">
              <p className="text-xs font-medium text-white/85">
                {activeStagePick
                  ? `${activeStagePick.type} · Suggested by ${activeStagePick.authorName}`
                  : 'Club Stage Ready'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Queue Form + List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleAddPick}
          className="lg:col-span-4 bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-semibold text-zinc-900">
            Suggest for Tonight
          </h3>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Title</label>
            <input
              type="text"
              required
              minLength={BLUEPRINT_LIMITS.PICK_TITLE_MIN}
              maxLength={BLUEPRINT_LIMITS.PICK_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Movie, album, or game name"
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PickType)}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
              >
                {ALLOWED_PICK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Director / Artist
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.PICK_CREATOR_MAX}
                value={creatorOrHost}
                onChange={(e) => setCreatorOrHost(e.target.value)}
                placeholder="e.g., Studio Ghibli"
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Pitch Note</label>
            <textarea
              rows={2}
              maxLength={BLUEPRINT_LIMITS.PICK_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why should the club watch or play this?"
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || title.trim().length < 2 || !creatorOrHost.trim()}
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? 'Adding to Queue...' : 'Add to Club Queue'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <h3 className="font-display text-lg font-semibold text-zinc-900">
              Lineup &amp; Voting
            </h3>
            <div className="flex items-center gap-1 p-1 bg-zinc-200/60 rounded-lg overflow-x-auto">
              {(['All', ...ALLOWED_PICK_TYPES] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTypeFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    typeFilter === tab
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 bg-white border border-zinc-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : filteredPicks.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center space-y-2">
              <p className="font-display text-lg font-semibold text-zinc-900">
                The Watch &amp; Play queue is empty
              </p>
              <p className="text-sm text-zinc-500">
                Add a movie, album, or party game on the left so friends can vote on it.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPicks.map((pick) => (
                <PickRow
                  key={pick.id}
                  pick={pick}
                  currentUserId={currentUser.uid}
                  onStatusChange={(p, next) => void handleStatusChange(p, next)}
                  onDelete={(id) => void handleDeletePick(id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
