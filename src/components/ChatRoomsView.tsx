import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  CornerUpLeft,
  Film,
  Gamepad2,
  Hash,
  Lock,
  MessageSquare,
  Music,
  Plus,
  Radio,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALLOWED_REACTIONS,
  ALLOWED_ROOM_CATEGORIES,
  BLUEPRINT_LIMITS,
  ChatRoom,
  CLUB_IMAGES,
  clampString,
  DirectChat,
  DirectMessage,
  formatClockTime,
  formatRelativeTime,
  generateSafeId,
  MessageReaction,
  ReactionEmoji,
  RoomCategory,
  RoomMessage,
  tsToMillis,
  UserPublic,
} from '../types/club';
import { SafeImage } from './SafeImage';

interface ChatRoomsViewProps {
  currentUser: UserPublic;
  members: UserPublic[];
  initialDirectChatTarget: UserPublic | null;
  onClearDirectChatTarget: () => void;
}

interface RoomMessageRowProps {
  room: ChatRoom;
  message: RoomMessage;
  currentUserId: string;
  onReply: (msg: RoomMessage) => void;
  onDelete: (msgId: string) => void;
}

const RoomMessageRow: React.FC<RoomMessageRowProps> = ({
  room,
  message,
  currentUserId,
  onReply,
  onDelete,
}) => {
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    const reactionsPath = `rooms/${room.id}/messages/${message.id}/reactions`;
    const q = room.isPublic
      ? query(
          collection(db, reactionsPath),
          where('roomId', '==', room.id),
          where('roomIsPublic', '==', true)
        )
      : query(
          collection(db, reactionsPath),
          where('roomId', '==', room.id),
          where('userId', '==', currentUserId)
        );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MessageReaction);
        setReactions(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, reactionsPath)
    );
    return () => unsub();
  }, [room.id, room.isPublic, message.id, currentUserId]);

  const reactionCounts = useMemo(() => {
    const map = new Map<ReactionEmoji, { count: number; mine: boolean }>();
    for (const r of reactions) {
      const existing = map.get(r.emoji) ?? { count: 0, mine: false };
      map.set(r.emoji, {
        count: existing.count + 1,
        mine: existing.mine || r.userId === currentUserId,
      });
    }
    return Array.from(map.entries());
  }, [reactions, currentUserId]);

  const toggleReaction = async (emoji: ReactionEmoji) => {
    const reactionPath = `rooms/${room.id}/messages/${message.id}/reactions/${currentUserId}`;
    const ref = doc(db, reactionPath);
    const mine = reactions.find((r) => r.userId === currentUserId);
    setShowPicker(false);

    try {
      if (mine && mine.emoji === emoji) {
        await deleteDoc(ref);
      } else if (mine) {
        await updateDoc(ref, { emoji });
      } else {
        await setDoc(ref, {
          userId: currentUserId,
          roomId: room.id,
          roomIsPublic: room.isPublic,
          messageId: message.id,
          emoji,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, reactionPath);
    }
  };

  const isOwn = message.senderId === currentUserId;

  return (
    <div className="group flex items-start gap-3 py-2.5 px-3 rounded-lg hover:bg-zinc-100/70 transition-colors">
      <SafeImage
        src={message.senderAvatar}
        alt={message.senderName}
        variant="avatar"
        fallbackLabel={message.senderName}
        className="w-9 h-9 rounded-full object-cover border border-zinc-200 mt-0.5"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-sm font-semibold text-zinc-900">{message.senderName}</span>
          <span className="text-xs text-zinc-500">@{message.senderHandle}</span>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">
            {formatClockTime(message.createdAt)}
          </span>
        </div>

        {message.replyToAuthor ? (
          <div className="mt-1 mb-1.5 pl-2.5 border-l border-zinc-300 text-xs text-zinc-500 truncate">
            Replying to <span className="font-medium text-zinc-700">{message.replyToAuthor}</span>
            {message.replyToPreview ? ` · ${message.replyToPreview}` : ''}
          </div>
        ) : null}

        <p className="text-sm text-zinc-800 leading-relaxed whitespace-pre-wrap break-words mt-0.5">
          {message.text}
        </p>

        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          {reactionCounts.map(([emoji, info]) => (
            <button
              key={emoji}
              type="button"
              onClick={() => void toggleReaction(emoji)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-md border transition-colors cursor-pointer ${
                info.mine
                  ? 'bg-[#E14B32]/10 border-[#E14B32]/40 text-[#B9321C] font-medium'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-300'
              }`}
            >
              <span>{emoji}</span>
              <span className="tabular-nums">{info.count}</span>
            </button>
          ))}

          <div className="relative opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowPicker((p) => !p)}
              className="px-2 py-0.5 text-xs text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded transition-colors cursor-pointer"
            >
              React
            </button>
            <button
              type="button"
              onClick={() => onReply(message)}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded transition-colors cursor-pointer"
            >
              <CornerUpLeft className="w-3 h-3" />
              <span>Reply</span>
            </button>
            {isOwn ? (
              <button
                type="button"
                onClick={() => onDelete(message.id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-xs text-zinc-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer"
                aria-label="Delete message"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            ) : null}

            {showPicker ? (
              <div className="absolute left-0 bottom-7 z-20 flex items-center gap-1 bg-white border border-zinc-200 rounded-lg p-1 shadow-md">
                {ALLOWED_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void toggleReaction(emoji)}
                    className="w-7 h-7 flex items-center justify-center rounded hover:bg-zinc-100 text-sm cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ChatRoomsView: React.FC<ChatRoomsViewProps> = ({
  currentUser,
  members,
  initialDirectChatTarget,
  onClearDirectChatTarget,
}) => {
  const [mode, setMode] = useState<'rooms' | 'dms'>('rooms');
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomMessages, setRoomMessages] = useState<RoomMessage[]>([]);
  const [replyTo, setReplyTo] = useState<RoomMessage | null>(null);

  const [directChats, setDirectChats] = useState<DirectChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);

  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Create Room Modal / Panel
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomDesc, setNewRoomDesc] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState<RoomCategory>('Watch Party');
  const [newRoomNowPlaying, setNewRoomNowPlaying] = useState('');
  const [newRoomPrivate, setNewRoomPrivate] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Now Playing Stage editor
  const [editingStage, setEditingStage] = useState(false);
  const [stageTitle, setStageTitle] = useState('');
  const [stageNote, setStageNote] = useState('');

  const timelineEndRef = useRef<HTMLDivElement | null>(null);

  // Listen to public rooms + owned private rooms
  useEffect(() => {
    let publicRooms: ChatRoom[] = [];
    let ownedRooms: ChatRoom[] = [];

    const syncCombined = () => {
      const merged = new Map<string, ChatRoom>();
      for (const r of [...publicRooms, ...ownedRooms]) {
        merged.set(r.id, r);
      }
      const sorted = Array.from(merged.values()).sort(
        (a, b) => tsToMillis(b.updatedAt) - tsToMillis(a.updatedAt)
      );
      setRooms(sorted);
      setRoomsLoading(false);
    };

    const unsubPublic = onSnapshot(
      query(collection(db, 'rooms'), where('isPublic', '==', true), limit(50)),
      (snap) => {
        publicRooms = snap.docs.map((d) => d.data() as ChatRoom);
        syncCombined();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'rooms')
    );

    const unsubOwned = onSnapshot(
      query(collection(db, 'rooms'), where('ownerId', '==', currentUser.uid), limit(25)),
      (snap) => {
        ownedRooms = snap.docs.map((d) => d.data() as ChatRoom);
        syncCombined();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'rooms')
    );

    return () => {
      unsubPublic();
      unsubOwned();
    };
  }, [currentUser.uid]);

  // Select default room when rooms load
  useEffect(() => {
    if (rooms.length > 0 && (!activeRoomId || !rooms.some((r) => r.id === activeRoomId))) {
      setActiveRoomId(rooms[0].id);
    }
  }, [rooms, activeRoomId]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? null,
    [rooms, activeRoomId]
  );

  // Listen to messages in active room
  useEffect(() => {
    if (!activeRoom || mode !== 'rooms') {
      setRoomMessages([]);
      return;
    }

    const msgPath = `rooms/${activeRoom.id}/messages`;
    const q = activeRoom.isPublic
      ? query(collection(db, msgPath), where('roomIsPublic', '==', true), limit(80))
      : query(collection(db, msgPath), where('senderId', '==', currentUser.uid), limit(80));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as RoomMessage)
          .sort((a, b) => tsToMillis(a.createdAt) - tsToMillis(b.createdAt));
        setRoomMessages(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, msgPath)
    );

    return () => unsub();
  }, [activeRoom, mode, currentUser.uid]);

  // Listen to 1-on-1 Direct Chats
  useEffect(() => {
    const q = query(
      collection(db, 'direct_chats'),
      where('participantIds', 'array-contains', currentUser.uid),
      limit(50)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as DirectChat)
          .sort((a, b) => tsToMillis(b.lastMessageAt) - tsToMillis(a.lastMessageAt));
        setDirectChats(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'direct_chats')
    );

    return () => unsub();
  }, [currentUser.uid]);

  const activeDirectChat = useMemo(
    () => directChats.find((c) => c.id === activeChatId) ?? null,
    [directChats, activeChatId]
  );

  // Listen to messages in active Direct Chat
  useEffect(() => {
    if (!activeDirectChat || mode !== 'dms') {
      setDirectMessages([]);
      return;
    }

    const path = `direct_chats/${activeDirectChat.id}/messages`;
    const q = query(
      collection(db, path),
      where('participantIds', 'array-contains', currentUser.uid),
      limit(120)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as DirectMessage)
          .sort((a, b) => tsToMillis(a.createdAt) - tsToMillis(b.createdAt));
        setDirectMessages(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );

    return () => unsub();
  }, [activeDirectChat, mode, currentUser.uid]);

  // Auto scroll timeline when new messages arrive
  useEffect(() => {
    timelineEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomMessages.length, directMessages.length]);

  // Open DM when triggered from Member Directory
  useEffect(() => {
    if (initialDirectChatTarget) {
      void handleStartDirectChat(initialDirectChatTarget);
      onClearDirectChatTarget();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDirectChatTarget]);

  const handleStartDirectChat = async (other: UserPublic) => {
    if (other.uid === currentUser.uid) return;
    setMode('dms');
    const [a, b] = [currentUser, other].sort((x, y) => x.uid.localeCompare(y.uid));
    const chatId = `${a.uid}_${b.uid}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const existing = directChats.find((c) => c.id === chatId);
    if (existing) {
      setActiveChatId(existing.id);
      return;
    }
    try {
      await setDoc(doc(db, 'direct_chats', chatId), {
        id: chatId,
        participantIds: [a.uid, b.uid],
        userAId: a.uid,
        userAName: clampString(a.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        userAAvatar: clampString(a.avatarUrl, BLUEPRINT_LIMITS.AVATAR_URL_MAX),
        userBId: b.uid,
        userBName: clampString(b.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        userBAvatar: clampString(b.avatarUrl, BLUEPRINT_LIMITS.AVATAR_URL_MAX),
        lastMessageText: '',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveChatId(chatId);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `direct_chats/${chatId}`);
    }
  };

  const handleSeedStarterRooms = async () => {
    if (seeding) return;
    setSeeding(true);
    const starterRooms: {
      id: string;
      title: string;
      description: string;
      category: RoomCategory;
      nowPlayingTitle: string;
      nowPlayingNote: string;
      coverImage: string;
    }[] = [
      {
        id: 'club_cinema_lounge',
        title: 'Midnight Cinema Lounge',
        description: 'Watch parties, director deep dives, and live reactions while the credits roll.',
        category: 'Watch Party',
        nowPlayingTitle: 'In the Mood for Love (2000)',
        nowPlayingNote: 'Tonight · 9:00 PM screening',
        coverImage: CLUB_IMAGES.cinemaNight,
      },
      {
        id: 'club_vinyl_beats',
        title: 'Vinyl & Late-Night Beats',
        description: 'Share albums, live sessions, and ambient study or hangout playlists.',
        category: 'Music Lounge',
        nowPlayingTitle: 'Khruangbin — Texas Moon EP',
        nowPlayingNote: 'Side A spinning now',
        coverImage: CLUB_IMAGES.musicSession,
      },
      {
        id: 'club_game_night',
        title: 'Tabletop & Trivia Hub',
        description: 'Organize co-op lobbies, chess rematches, and weekend party game nights.',
        category: 'Game Night',
        nowPlayingTitle: 'Friday Club Trivia & Chess',
        nowPlayingNote: 'Open table · Drop in anytime',
        coverImage: CLUB_IMAGES.gameNight,
      },
    ];

    try {
      for (const r of starterRooms) {
        const roomRef = doc(db, 'rooms', r.id);
        await setDoc(roomRef, {
          id: r.id,
          title: r.title,
          description: r.description,
          category: r.category,
          ownerId: currentUser.uid,
          ownerName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
          isPublic: true,
          nowPlayingTitle: r.nowPlayingTitle,
          nowPlayingNote: r.nowPlayingNote,
          coverImage: r.coverImage,
          messageCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setActiveRoomId(starterRooms[0].id);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'rooms');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = clampString(newRoomTitle, BLUEPRINT_LIMITS.ROOM_TITLE_MAX);
    if (title.length < BLUEPRINT_LIMITS.ROOM_TITLE_MIN || creatingRoom) return;

    setCreatingRoom(true);
    const roomId = generateSafeId('room');
    const coverByCategory: Record<RoomCategory, string> = {
      'Watch Party': CLUB_IMAGES.cinemaNight,
      'Music Lounge': CLUB_IMAGES.musicSession,
      'Game Night': CLUB_IMAGES.gameNight,
      'General Hangout': CLUB_IMAGES.heroLounge,
    };

    try {
      await setDoc(doc(db, 'rooms', roomId), {
        id: roomId,
        title,
        description: clampString(newRoomDesc, BLUEPRINT_LIMITS.ROOM_DESC_MAX),
        category: newRoomCategory,
        ownerId: currentUser.uid,
        ownerName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        isPublic: !newRoomPrivate,
        nowPlayingTitle: clampString(newRoomNowPlaying, BLUEPRINT_LIMITS.NOW_PLAYING_MAX),
        nowPlayingNote: newRoomPrivate ? 'Private lounge' : 'Open club room',
        coverImage: coverByCategory[newRoomCategory],
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveRoomId(roomId);
      setNewRoomTitle('');
      setNewRoomDesc('');
      setNewRoomNowPlaying('');
      setNewRoomPrivate(false);
      setShowCreateRoom(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    try {
      await updateDoc(doc(db, 'rooms', activeRoom.id), {
        nowPlayingTitle: clampString(stageTitle, BLUEPRINT_LIMITS.NOW_PLAYING_MAX),
        nowPlayingNote: clampString(stageNote, BLUEPRINT_LIMITS.NOW_PLAYING_MAX),
        updatedAt: serverTimestamp(),
      });
      setEditingStage(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoom.id}`);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = clampString(composerText, BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX);
    if (!text || sending) return;

    setSending(true);
    try {
      if (mode === 'rooms' && activeRoom) {
        const msgId = generateSafeId('msg');
        const batch = writeBatch(db);
        const msgRef = doc(db, 'rooms', activeRoom.id, 'messages', msgId);
        const roomRef = doc(db, 'rooms', activeRoom.id);

        batch.set(msgRef, {
          id: msgId,
          roomId: activeRoom.id,
          roomIsPublic: activeRoom.isPublic,
          senderId: currentUser.uid,
          senderName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
          senderHandle: currentUser.handle,
          senderAvatar: clampString(currentUser.avatarUrl, BLUEPRINT_LIMITS.AVATAR_URL_MAX),
          text,
          replyToAuthor: replyTo ? clampString(replyTo.senderName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) : '',
          replyToPreview: replyTo ? clampString(replyTo.text, BLUEPRINT_LIMITS.REPLY_PREVIEW_MAX) : '',
          createdAt: serverTimestamp(),
        });

        batch.update(roomRef, {
          messageCount: increment(1),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        setReplyTo(null);
      } else if (mode === 'dms' && activeDirectChat) {
        const msgId = generateSafeId('dm');
        const msgRef = doc(db, 'direct_chats', activeDirectChat.id, 'messages', msgId);
        const chatRef = doc(db, 'direct_chats', activeDirectChat.id);
        const batch = writeBatch(db);
        batch.set(msgRef, {
          id: msgId,
          chatId: activeDirectChat.id,
          participantIds: activeDirectChat.participantIds,
          senderId: currentUser.uid,
          senderName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
          text,
          createdAt: serverTimestamp(),
        });
        batch.update(chatRef, {
          lastMessageText: clampString(text, 200),
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
      setComposerText('');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        mode === 'rooms' && activeRoom
          ? `rooms/${activeRoom.id}/messages`
          : `direct_chats/${activeDirectChat?.id ?? ''}/messages`
      );
    } finally {
      setSending(false);
    }
  };

  const handleDeleteRoomMessage = async (msgId: string) => {
    if (!activeRoom) return;
    const path = `rooms/${activeRoom.id}/messages/${msgId}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleDeleteRoom = async (room: ChatRoom) => {
    if (room.ownerId !== currentUser.uid) return;
    try {
      await deleteDoc(doc(db, 'rooms', room.id));
      if (activeRoomId === room.id) {
        setActiveRoomId(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `rooms/${room.id}`);
    }
  };

  const otherDmMembers = useMemo(
    () => members.filter((m) => m.uid !== currentUser.uid),
    [members, currentUser.uid]
  );

  const getOtherParticipant = (chat: DirectChat) => {
    if (chat.userAId === currentUser.uid) {
      return { id: chat.userBId, name: chat.userBName, avatar: chat.userBAvatar };
    }
    return { id: chat.userAId, name: chat.userAName, avatar: chat.userAAvatar };
  };

  const CategoryIcon = (category: RoomCategory) => {
    switch (category) {
      case 'Watch Party':
        return Film;
      case 'Music Lounge':
        return Music;
      case 'Game Night':
        return Gamepad2;
      default:
        return Hash;
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[680px]">
      {/* Left Rail: Rooms & DMs */}
      <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-zinc-200 rounded-xl flex flex-col overflow-hidden">
        <div className="p-4 border-b border-zinc-200 space-y-3">
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('rooms')}
              className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'rooms'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Lounges ({rooms.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('dms')}
              className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'dms'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Direct ({directChats.length})
            </button>
          </div>

          {mode === 'rooms' ? (
            <button
              type="button"
              onClick={() => setShowCreateRoom((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-zinc-900 bg-zinc-100 hover:bg-zinc-200/80 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showCreateRoom ? 'Close New Room Form' : 'Create Chat Lounge'}</span>
            </button>
          ) : null}
        </div>

        {mode === 'rooms' && showCreateRoom ? (
          <form onSubmit={handleCreateRoom} className="p-4 border-b border-zinc-200 bg-[#FAF9F6] space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Lounge Title</label>
              <input
                type="text"
                required
                minLength={BLUEPRINT_LIMITS.ROOM_TITLE_MIN}
                maxLength={BLUEPRINT_LIMITS.ROOM_TITLE_MAX}
                value={newRoomTitle}
                onChange={(e) => setNewRoomTitle(e.target.value)}
                placeholder="e.g., Sunday Film Club"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Category</label>
              <select
                value={newRoomCategory}
                onChange={(e) => setNewRoomCategory(e.target.value as RoomCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
              >
                {ALLOWED_ROOM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Now Playing / Topic
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.NOW_PLAYING_MAX}
                value={newRoomNowPlaying}
                onChange={(e) => setNewRoomNowPlaying(e.target.value)}
                placeholder="Optional movie, track, or topic"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
              <textarea
                rows={2}
                maxLength={BLUEPRINT_LIMITS.ROOM_DESC_MAX}
                value={newRoomDesc}
                onChange={(e) => setNewRoomDesc(e.target.value)}
                placeholder="What is this lounge about?"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32] resize-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-600 cursor-pointer">
              <input
                type="checkbox"
                checked={newRoomPrivate}
                onChange={(e) => setNewRoomPrivate(e.target.checked)}
                className="rounded border-zinc-300 text-[#E14B32] focus:ring-[#E14B32]"
              />
              <span>Private personal notebook room</span>
            </label>
            <button
              type="submit"
              disabled={creatingRoom || newRoomTitle.trim().length < 2}
              className="w-full px-3 py-2 text-xs font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {creatingRoom ? 'Opening Lounge...' : 'Open Lounge'}
            </button>
          </form>
        ) : null}

        <div className="flex-1 overflow-y-auto club-scroll divide-y divide-zinc-100">
          {mode === 'rooms' ? (
            roomsLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 bg-zinc-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : rooms.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <MessageSquare className="w-7 h-7 text-zinc-300 mx-auto" />
                <p className="text-sm font-medium text-zinc-800">No lounges open yet</p>
                <p className="text-xs text-zinc-500">
                  Open the three starter club lounges or create your own room above.
                </p>
                <button
                  type="button"
                  onClick={handleSeedStarterRooms}
                  disabled={seeding}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {seeding ? 'Opening Lounges...' : 'Open Starter Club Lounges'}
                </button>
              </div>
            ) : (
              rooms.map((room) => {
                const Icon = CategoryIcon(room.category);
                const selected = room.id === activeRoomId;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setActiveRoomId(room.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                      selected ? 'bg-[#FAF9F6]' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        selected ? 'bg-[#E14B32] text-white' : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {room.isPublic ? (
                        <Icon className="w-4 h-4" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-semibold truncate ${
                            selected ? 'text-zinc-900' : 'text-zinc-800'
                          }`}
                        >
                          {room.title}
                        </span>
                        <span className="text-xs font-mono text-zinc-400 tabular-nums shrink-0">
                          {room.messageCount}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 truncate mt-0.5">
                        {room.category}
                        {room.nowPlayingTitle ? ` · ${room.nowPlayingTitle}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })
            )
          ) : (
            <div>
              {directChats.length > 0 ? (
                <div className="divide-y divide-zinc-100">
                  {directChats.map((chat) => {
                    const peer = getOtherParticipant(chat);
                    const selected = chat.id === activeChatId;
                    return (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => setActiveChatId(chat.id)}
                        className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                          selected ? 'bg-[#FAF9F6]' : 'hover:bg-zinc-50'
                        }`}
                      >
                        <SafeImage
                          src={peer.avatar}
                          alt={peer.name}
                          variant="avatar"
                          fallbackLabel={peer.name}
                          className="w-9 h-9 rounded-full object-cover border border-zinc-200"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-zinc-900 truncate">
                              {peer.name}
                            </span>
                            <span className="text-xs font-mono text-zinc-400 tabular-nums shrink-0">
                              {formatRelativeTime(chat.lastMessageAt)}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 truncate mt-0.5">
                            {chat.lastMessageText || 'Say hello in private chat'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className="p-4 border-t border-zinc-100">
                <p className="text-xs font-semibold text-zinc-500 mb-2.5 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>Start a 1-on-1 Chat</span>
                </p>
                {otherDmMembers.length === 0 ? (
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    Invite a friend to sign in so you can message them directly here.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {otherDmMembers.map((member) => (
                      <button
                        key={member.uid}
                        type="button"
                        onClick={() => void handleStartDirectChat(member)}
                        className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-zinc-100 text-left transition-colors cursor-pointer"
                      >
                        <SafeImage
                          src={member.avatarUrl}
                          alt={member.displayName}
                          variant="avatar"
                          fallbackLabel={member.displayName}
                          className="w-7 h-7 rounded-full object-cover border border-zinc-200"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-zinc-800 truncate">
                            {member.displayName}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">@{member.handle}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Real-Time Chat Pane */}
      <section className="lg:col-span-8 xl:col-span-9 bg-white border border-zinc-200 rounded-xl flex flex-col overflow-hidden min-h-[580px]">
        {mode === 'rooms' && activeRoom ? (
          <>
            {/* Room Header */}
            <div className="px-6 py-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="font-display text-xl font-bold text-zinc-900 truncate">
                    {activeRoom.title}
                  </h2>
                  {activeRoom.ownerId === currentUser.uid ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoom(activeRoom)}
                      className="text-xs text-zinc-400 hover:text-red-700 transition-colors cursor-pointer"
                      title="Delete room"
                    >
                      Delete room
                    </button>
                  ) : null}
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  {activeRoom.category} · Hosted by {activeRoom.ownerName} ·{' '}
                  <span className="tabular-nums">{activeRoom.messageCount}</span> messages
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setStageTitle(activeRoom.nowPlayingTitle);
                    setStageNote(activeRoom.nowPlayingNote);
                    setEditingStage((v) => !v);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200/80 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {editingStage ? 'Cancel Stage Edit' : 'Set Now Playing'}
                </button>
              </div>
            </div>

            {/* Now Playing Stage Strip */}
            {(activeRoom.nowPlayingTitle || editingStage) ? (
              <div className="px-6 py-3 bg-[#FAF9F6] border-b border-zinc-200">
                {editingStage ? (
                  <form onSubmit={handleSaveStage} className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.NOW_PLAYING_MAX}
                      value={stageTitle}
                      onChange={(e) => setStageTitle(e.target.value)}
                      placeholder="What is playing or being discussed?"
                      className="flex-1 px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                    />
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.NOW_PLAYING_MAX}
                      value={stageNote}
                      onChange={(e) => setStageNote(e.target.value)}
                      placeholder="Short stage note (e.g., Episode 3)"
                      className="sm:w-52 px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      Update Stage
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Radio className="w-3.5 h-3.5 text-[#E14B32] shrink-0" />
                      <span className="font-semibold text-zinc-900 truncate">
                        {activeRoom.nowPlayingTitle}
                      </span>
                      {activeRoom.nowPlayingNote ? (
                        <span className="text-zinc-500 truncate">
                          · {activeRoom.nowPlayingNote}
                        </span>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {/* Message Timeline */}
            <div className="flex-1 overflow-y-auto club-scroll px-4 py-4 space-y-1 max-h-[460px]">
              {roomMessages.length === 0 ? (
                <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-6">
                  <p className="font-display text-lg font-semibold text-zinc-800">
                    Welcome to {activeRoom.title}
                  </p>
                  <p className="text-sm text-zinc-500 max-w-md mt-1">
                    {activeRoom.description || 'Send the first message below to start the lounge chat.'}
                  </p>
                </div>
              ) : (
                roomMessages.map((msg) => (
                  <RoomMessageRow
                    key={msg.id}
                    room={activeRoom}
                    message={msg}
                    currentUserId={currentUser.uid}
                    onReply={(m) => setReplyTo(m)}
                    onDelete={(id) => void handleDeleteRoomMessage(id)}
                  />
                ))
              )}
              <div ref={timelineEndRef} />
            </div>

            {/* Composer */}
            <form onSubmit={handleSendMessage} className="p-4 border-t border-zinc-200 bg-white">
              {replyTo ? (
                <div className="mb-2 px-3 py-1.5 bg-[#FAF9F6] border border-zinc-200 rounded-lg flex items-center justify-between gap-3 text-xs text-zinc-600">
                  <span className="truncate">
                    Replying to <strong className="text-zinc-900">{replyTo.senderName}</strong>:{' '}
                    {replyTo.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                    aria-label="Cancel reply"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null}

              <div className="flex items-center gap-3">
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder={`Message ${activeRoom.title}...`}
                  className="flex-1 px-4 py-2.5 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                />
                <button
                  type="submit"
                  disabled={sending || !composerText.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </>
        ) : mode === 'dms' && activeDirectChat ? (
          <>
            {/* DM Header */}
            {(() => {
              const peer = getOtherParticipant(activeDirectChat);
              return (
                <div className="px-6 py-4 border-b border-zinc-200 flex items-center gap-3">
                  <SafeImage
                    src={peer.avatar}
                    alt={peer.name}
                    variant="avatar"
                    fallbackLabel={peer.name}
                    className="w-9 h-9 rounded-full object-cover border border-zinc-200"
                  />
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-900">{peer.name}</h2>
                    <p className="text-xs text-zinc-500">Private 1-on-1 Direct Chat</p>
                  </div>
                </div>
              );
            })()}

            <div className="flex-1 overflow-y-auto club-scroll px-5 py-4 space-y-3 max-h-[480px]">
              {directMessages.length === 0 ? (
                <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center">
                  <p className="font-display text-lg font-semibold text-zinc-800">
                    Start a private conversation
                  </p>
                  <p className="text-sm text-zinc-500 mt-1">
                    Messages here are private between the two of you.
                  </p>
                </div>
              ) : (
                directMessages.map((dm) => {
                  const isMine = dm.senderId === currentUser.uid;
                  return (
                    <div
                      key={dm.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[75%] px-4 py-2.5 rounded-xl text-sm leading-relaxed ${
                          isMine
                            ? 'bg-zinc-900 text-white'
                            : 'bg-[#FAF9F6] border border-zinc-200 text-zinc-800'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{dm.text}</p>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400 tabular-nums mt-1 px-1">
                        {dm.senderName} · {formatClockTime(dm.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={timelineEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="p-4 border-t border-zinc-200 bg-white">
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder="Write a direct message..."
                  className="flex-1 px-4 py-2.5 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                />
                <button
                  type="submit"
                  disabled={sending || !composerText.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <MessageSquare className="w-8 h-8 text-zinc-300 mb-3" />
            <h2 className="font-display text-xl font-semibold text-zinc-900">
              {mode === 'rooms' ? 'Select or open a chat lounge' : 'Select a direct message'}
            </h2>
            <p className="text-sm text-zinc-500 max-w-sm mt-1.5">
              {mode === 'rooms'
                ? 'Choose a lounge on the left or open the starter club lounges to begin chatting.'
                : 'Pick a conversation or click any club member on the left to start a 1-on-1 chat.'}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
