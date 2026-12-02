import { Timestamp } from 'firebase/firestore';

export const ALLOWED_GENRES = ['Cinema', 'Music', 'Gaming', 'Comedy', 'Books'] as const;
export type FavoriteGenre = (typeof ALLOWED_GENRES)[number];

export const ALLOWED_ROOM_CATEGORIES = [
  'Watch Party',
  'Music Lounge',
  'Game Night',
  'General Hangout',
] as const;
export type RoomCategory = (typeof ALLOWED_ROOM_CATEGORIES)[number];

export const ALLOWED_POST_CATEGORIES = [
  'Photography',
  'Reels',
  'Cinema',
  'Music',
  'Gaming',
  'Hangout',
] as const;
export type PostCategory = (typeof ALLOWED_POST_CATEGORIES)[number];

export const ALLOWED_PICK_TYPES = ['Movie', 'Music', 'Game', 'Watchlist'] as const;
export type PickType = (typeof ALLOWED_PICK_TYPES)[number];

export const ALLOWED_REACTIONS = ['❤️', '🔥', '😂', '🎬', '🎵'] as const;
export type ReactionEmoji = (typeof ALLOWED_REACTIONS)[number];

export const STORY_BACKGROUNDS = [
  { label: 'Charcoal', hex: '#18181B' },
  { label: 'Vermilion', hex: '#E14B32' },
  { label: 'Midnight', hex: '#1E3A5F' },
  { label: 'Forest', hex: '#2D4A3E' },
  { label: 'Plum', hex: '#4A2545' },
] as const;

export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  HANDLE_PATTERN: /^[a-zA-Z0-9_]+$/,
  DISPLAY_NAME_MAX: 60,
  HANDLE_MIN: 2,
  HANDLE_MAX: 32,
  BIO_MAX: 240,
  STATUS_MAX: 80,
  AVATAR_URL_MAX: 500,
  ROOM_TITLE_MIN: 2,
  ROOM_TITLE_MAX: 80,
  ROOM_DESC_MAX: 240,
  NOW_PLAYING_MAX: 120,
  MESSAGE_TEXT_MAX: 1000,
  REPLY_PREVIEW_MAX: 120,
  POST_TITLE_MIN: 2,
  POST_TITLE_MAX: 120,
  POST_CONTENT_MAX: 1200,
  MEDIA_URL_MAX: 750000,
  MEDIA_TAG_MAX: 120,
  COMMENT_TEXT_MAX: 500,
  STORY_CAPTION_MAX: 240,
  PICK_TITLE_MIN: 2,
  PICK_TITLE_MAX: 100,
  PICK_CREATOR_MAX: 80,
  PICK_NOTE_MAX: 240,
} as const;

export interface UserPublic {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  favoriteGenre: FavoriteGenre;
  statusText: string;
  visibility: 'public';
  isOnline: boolean;
  lastSeenAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatRoom {
  id: string;
  title: string;
  description: string;
  category: RoomCategory;
  ownerId: string;
  ownerName: string;
  isPublic: boolean;
  nowPlayingTitle: string;
  nowPlayingNote: string;
  coverImage: string;
  messageCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  roomIsPublic: boolean;
  senderId: string;
  senderName: string;
  senderHandle: string;
  senderAvatar: string;
  text: string;
  replyToAuthor: string;
  replyToPreview: string;
  createdAt: Timestamp | null;
}

export interface MessageReaction {
  userId: string;
  roomId: string;
  roomIsPublic: boolean;
  messageId: string;
  emoji: ReactionEmoji;
  createdAt: Timestamp | null;
}

export interface DirectChat {
  id: string;
  participantIds: string[];
  userAId: string;
  userAName: string;
  userAAvatar: string;
  userBId: string;
  userBName: string;
  userBAvatar: string;
  lastMessageText: string;
  lastMessageAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DirectMessage {
  id: string;
  chatId: string;
  participantIds: string[];
  senderId: string;
  senderName: string;
  text: string;
  createdAt: Timestamp | null;
}

export type PostMediaType = 'none' | 'photo' | 'video';

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  category: PostCategory;
  title: string;
  content: string;
  mediaType: PostMediaType;
  mediaUrl: string;
  mediaTag: string;
  visibility: 'public';
  likesCount: number;
  commentsCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  text: string;
  visibility: 'public';
  createdAt: Timestamp | null;
}

export type StoryMediaType = 'photo' | 'video' | 'note';

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  mediaType: StoryMediaType;
  mediaUrl: string;
  caption: string;
  backgroundColor: string;
  visibility: 'public';
  viewsCount: number;
  expiresAt: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface EntertainmentPick {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  creatorOrHost: string;
  type: PickType;
  note: string;
  votesCount: number;
  status: 'queued' | 'playing' | 'completed';
  visibility: 'public';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export function generateSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function sanitizeHandle(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, BLUEPRINT_LIMITS.HANDLE_MAX);
  return cleaned.length >= BLUEPRINT_LIMITS.HANDLE_MIN ? cleaned : `member_${cleaned || '01'}`;
}

export function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function tsToMillis(ts: Timestamp | null | undefined): number {
  if (!ts) return 0;
  try {
    return ts.toMillis();
  } catch {
    return 0;
  }
}

export function formatRelativeTime(ts: Timestamp | null | undefined): string {
  const ms = tsToMillis(ts);
  if (!ms) return 'just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatClockTime(ts: Timestamp | null | undefined): string {
  const ms = tsToMillis(ts);
  if (!ms) return '--:--';
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isRecentlyOnline(member: UserPublic): boolean {
  if (!member.isOnline) return false;
  const ms = tsToMillis(member.lastSeenAt);
  if (!ms) return member.isOnline;
  return Date.now() - ms < 5 * 60 * 1000;
}

export const CLUB_IMAGES = {
  heroLounge: '/src/assets/images/hero_club_lounge_1796202415491.jpg',
  cinemaNight: '/src/assets/images/entertainment_cinema_night_1796202414703.jpg',
  musicSession: '/src/assets/images/entertainment_music_session_1796202415483.jpg',
  gameNight: '/src/assets/images/entertainment_arcade_games_1796202415898.jpg',
  hostAvatar: '/src/assets/images/club_avatar_host_1796202416140.jpg',
} as const;
