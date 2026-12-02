import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bookmark,
  Camera,
  Film,
  Grid,
  Heart,
  LayoutList,
  MessageCircle,
  Send,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { CLUB_IMAGES, formatRelativeTime, SocialPost, tsToMillis } from '../types/club';
import { MediaFrame } from './MediaFrame';
import { SafeImage } from './SafeImage';
import { StoriesBar } from './StoriesBar';

interface LandingViewProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  authError: string | null;
}

interface ShowcasePost {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  category: string;
  title: string;
  caption: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  likesLabel: number;
  commentsLabel: number;
  timeLabel: string;
}

const SHOWCASE_POSTS: ShowcasePost[] = [
  {
    id: 'showcase_1',
    authorName: 'Poojitha Arelli',
    authorHandle: 'poojitha_arelli',
    authorAvatar: CLUB_IMAGES.hostAvatar,
    category: 'Photography',
    title: 'Golden hour at Friends Club Lounge',
    caption:
      'Welcome to Friends Club. Share your favorite photos, short video reels, and 24-hour stories right here with friends.',
    mediaType: 'photo',
    mediaUrl: CLUB_IMAGES.heroLounge,
    likesLabel: 42,
    commentsLabel: 8,
    timeLabel: '2h ago',
  },
  {
    id: 'showcase_2',
    authorName: 'Friends Club Cinema',
    authorHandle: 'cinema_lounge',
    authorAvatar: CLUB_IMAGES.cinemaNight,
    category: 'Cinema',
    title: 'Friday Midnight Screening',
    caption:
      'Projector warmed up and popcorn ready. Drop your movie picks in Watch & Play or chat live during the film.',
    mediaType: 'photo',
    mediaUrl: CLUB_IMAGES.cinemaNight,
    likesLabel: 31,
    commentsLabel: 5,
    timeLabel: '5h ago',
  },
  {
    id: 'showcase_3',
    authorName: 'Vinyl & Beats',
    authorHandle: 'vinyl_session',
    authorAvatar: CLUB_IMAGES.musicSession,
    category: 'Music',
    title: 'Late-night analog listening session',
    caption:
      'Spinning acoustic records by the window. Post your current track or video clip to the public stream.',
    mediaType: 'photo',
    mediaUrl: CLUB_IMAGES.musicSession,
    likesLabel: 27,
    commentsLabel: 4,
    timeLabel: '8h ago',
  },
];

export const LandingView: React.FC<LandingViewProps> = ({
  onSignIn,
  isSigningIn,
  authError,
}) => {
  const [publicPosts, setPublicPosts] = useState<SocialPost[]>([]);
  const [viewMode, setViewMode] = useState<'feed' | 'explore'>('feed');
  const [lightboxMedia, setLightboxMedia] = useState<{
    title: string;
    author: string;
    handle: string;
    caption: string;
    mediaUrl: string;
  } | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(24));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SocialPost)
          .sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
        setPublicPosts(list);
      },
      () => {
        // Keep graceful showcase view if offline before sign-in
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!lightboxMedia) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxMedia(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxMedia]);

  const hasLivePosts = publicPosts.length > 0;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-zinc-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setViewMode('feed')}
            className="font-display text-xl font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Friends Club
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setViewMode('feed')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'feed'
                  ? 'border-[#E14B32] text-zinc-900 font-semibold'
                  : 'border-transparent text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Home Feed
            </button>
            <button
              type="button"
              onClick={() => setViewMode('explore')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'explore'
                  ? 'border-[#E14B32] text-zinc-900 font-semibold'
                  : 'border-transparent text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Explore
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="py-1 border-b-2 border-transparent text-zinc-600 hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chat Rooms
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="py-1 border-b-2 border-transparent text-zinc-600 hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Watch &amp; Play
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="px-4 py-2 text-sm font-medium text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E14B32]"
            >
              {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </header>

      {/* Instagram-style 2-Column Home Layout */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authError ? (
          <div
            role="alert"
            className="mb-6 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
          >
            Sign-in error: {authError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Center Instagram Feed Column */}
          <div className="lg:col-span-8 space-y-5">
            {/* Stories Tray */}
            <StoriesBar currentUser={null} onRequireSignIn={onSignIn} />

            {/* Quick Mobile Feed / Explore Switcher + Post Prompt */}
            <div className="bg-white border border-zinc-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4 text-zinc-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900 truncate">
                    Post a photo, video, or 24h story
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate">
                    Sign in to share publicly and chat with friends
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex md:hidden items-center p-1 bg-zinc-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode('feed')}
                    className={`p-1.5 rounded cursor-pointer ${
                      viewMode === 'feed' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
                    }`}
                    aria-label="Feed view"
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('explore')}
                    className={`p-1.5 rounded cursor-pointer ${
                      viewMode === 'explore' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
                    }`}
                    aria-label="Explore grid"
                  >
                    <Grid className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Create Post
                </button>
              </div>
            </div>

            {/* Explore Grid Mode */}
            {viewMode === 'explore' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                {(hasLivePosts
                  ? publicPosts.map((p) => ({
                      id: p.id,
                      title: p.title,
                      author: p.authorName,
                      handle: p.authorHandle,
                      caption: p.content,
                      mediaType: p.mediaType,
                      mediaUrl: p.mediaUrl,
                      likes: p.likesCount,
                    }))
                  : SHOWCASE_POSTS.map((s) => ({
                      id: s.id,
                      title: s.title,
                      author: s.authorName,
                      handle: s.authorHandle,
                      caption: s.caption,
                      mediaType: s.mediaType,
                      mediaUrl: s.mediaUrl,
                      likes: s.likesLabel,
                    }))
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.mediaType === 'photo' && item.mediaUrl) {
                        setLightboxMedia({
                          title: item.title,
                          author: item.author,
                          handle: item.handle,
                          caption: item.caption,
                          mediaUrl: item.mediaUrl,
                        });
                      } else {
                        onSignIn();
                      }
                    }}
                    className="group relative aspect-square rounded-lg overflow-hidden border border-zinc-200 bg-white text-left cursor-pointer"
                  >
                    {item.mediaType === 'photo' && item.mediaUrl ? (
                      <SafeImage
                        src={item.mediaUrl}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        fallbackLabel={item.title}
                      />
                    ) : (
                      <div className="w-full h-full p-3 flex flex-col justify-between bg-zinc-50">
                        <Film className="w-4 h-4 text-zinc-400" />
                        <p className="font-display text-xs font-semibold text-zinc-900 line-clamp-3">
                          {item.title}
                        </p>
                        <span className="text-[11px] text-zinc-500 truncate">@{item.handle}</span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2.5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between text-[11px] text-white">
                      <span className="truncate font-medium">@{item.handle}</span>
                      <span className="tabular-nums shrink-0">{item.likes} ♥</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : hasLivePosts ? (
              /* Live Public Instagram Posts from Firestore */
              <div className="space-y-6">
                {publicPosts.map((post) => (
                  <article
                    key={post.id}
                    className="bg-white border border-zinc-200 rounded-xl overflow-hidden"
                  >
                    {/* Post Header */}
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <SafeImage
                          src={post.authorAvatar}
                          alt={post.authorName}
                          variant="avatar"
                          fallbackLabel={post.authorName}
                          className="w-9 h-9 rounded-full object-cover border border-zinc-200"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-zinc-900 truncate">
                              {post.authorName}
                            </span>
                            <span className="text-xs text-zinc-400">·</span>
                            <span className="text-xs text-zinc-500 whitespace-nowrap">
                              {formatRelativeTime(post.createdAt)}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate">
                            @{post.authorHandle} · {post.category}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Edge-to-Edge Media */}
                    {post.mediaType !== 'none' && post.mediaUrl ? (
                      <div className="px-0 sm:px-4">
                        <MediaFrame
                          mediaType={post.mediaType}
                          mediaUrl={post.mediaUrl}
                          title={post.title}
                          aspectClass="aspect-[4/3]"
                          onOpenPhoto={
                            post.mediaType === 'photo'
                              ? () =>
                                  setLightboxMedia({
                                    title: post.title,
                                    author: post.authorName,
                                    handle: post.authorHandle,
                                    caption: post.content,
                                    mediaUrl: post.mediaUrl,
                                  })
                              : undefined
                          }
                        />
                      </div>
                    ) : null}

                    {/* Action Icons Row */}
                    <div className="px-4 pt-3 pb-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={onSignIn}
                            className="text-zinc-700 hover:text-[#E14B32] transition-colors cursor-pointer"
                            aria-label="Sign in to like"
                          >
                            <Heart className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={onSignIn}
                            className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
                            aria-label="Sign in to comment"
                          >
                            <MessageCircle className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={onSignIn}
                            className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
                            aria-label="Sign in to share to chat"
                          >
                            <Send className="w-5 h-5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={onSignIn}
                          className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
                          aria-label="Sign in to save"
                        >
                          <Bookmark className="w-5 h-5" />
                        </button>
                      </div>

                      <p className="text-xs font-semibold text-zinc-900 tabular-nums">
                        {post.likesCount} {post.likesCount === 1 ? 'like' : 'likes'}
                      </p>

                      <p className="text-sm text-zinc-800 leading-relaxed">
                        <span className="font-semibold mr-1.5">@{post.authorHandle}</span>
                        <span className="font-medium text-zinc-900 mr-1.5">{post.title}</span>
                        <span className="text-zinc-700">{post.content}</span>
                      </p>

                      {post.commentsCount > 0 ? (
                        <button
                          type="button"
                          onClick={onSignIn}
                          className="text-xs text-zinc-500 hover:text-zinc-800 cursor-pointer"
                        >
                          View all {post.commentsCount} comments
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              /* Starter Instagram Showcase Feed when no user posts exist yet */
              <div className="space-y-6">
                {SHOWCASE_POSTS.map((post) => (
                  <article
                    key={post.id}
                    className="bg-white border border-zinc-200 rounded-xl overflow-hidden"
                  >
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <SafeImage
                          src={post.authorAvatar}
                          alt={post.authorName}
                          variant="avatar"
                          fallbackLabel={post.authorName}
                          className="w-9 h-9 rounded-full object-cover border border-zinc-200"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-zinc-900 truncate">
                              {post.authorName}
                            </span>
                            <span className="text-xs text-zinc-400">·</span>
                            <span className="text-xs text-zinc-500">{post.timeLabel}</span>
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate">
                            @{post.authorHandle} · {post.category}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="px-0 sm:px-4">
                      <MediaFrame
                        mediaType={post.mediaType}
                        mediaUrl={post.mediaUrl}
                        title={post.title}
                        aspectClass="aspect-[4/3]"
                        onOpenPhoto={() =>
                          setLightboxMedia({
                            title: post.title,
                            author: post.authorName,
                            handle: post.authorHandle,
                            caption: post.caption,
                            mediaUrl: post.mediaUrl,
                          })
                        }
                      />
                    </div>

                    <div className="px-4 pt-3 pb-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={onSignIn}
                            className="text-zinc-700 hover:text-[#E14B32] transition-colors cursor-pointer"
                            aria-label="Sign in to like"
                          >
                            <Heart className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={onSignIn}
                            className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
                            aria-label="Sign in to comment"
                          >
                            <MessageCircle className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={onSignIn}
                            className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
                            aria-label="Sign in to share"
                          >
                            <Send className="w-5 h-5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={onSignIn}
                          className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
                          aria-label="Sign in to save"
                        >
                          <Bookmark className="w-5 h-5" />
                        </button>
                      </div>

                      <p className="text-xs font-semibold text-zinc-900 tabular-nums">
                        {post.likesLabel} likes
                      </p>

                      <p className="text-sm text-zinc-800 leading-relaxed">
                        <span className="font-semibold mr-1.5">@{post.authorHandle}</span>
                        <span className="font-medium text-zinc-900 mr-1.5">{post.title}</span>
                        <span className="text-zinc-700">{post.caption}</span>
                      </p>

                      <button
                        type="button"
                        onClick={onSignIn}
                        className="text-xs text-zinc-500 hover:text-zinc-800 cursor-pointer"
                      >
                        Sign in to view &amp; add comments ({post.commentsLabel})
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Right Instagram Sidebar */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
            {/* Creator Card */}
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SafeImage
                    src={CLUB_IMAGES.hostAvatar}
                    alt="Poojitha Arelli"
                    variant="avatar"
                    fallbackLabel="Poojitha Arelli"
                    className="w-12 h-12 rounded-full object-cover border border-zinc-200"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-zinc-900 truncate">
                      Poojitha Arelli
                    </p>
                    <p className="text-xs text-zinc-500 truncate">
                      @poojitha_arelli · Creator
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs font-semibold text-[#E14B32] hover:text-[#B9321C] whitespace-nowrap cursor-pointer"
                >
                  Join Club
                </button>
              </div>

              <p className="text-xs text-zinc-600 leading-relaxed pt-3 border-t border-zinc-100">
                Friends Club is a lightweight Instagram-style space created by{' '}
                <span className="font-semibold text-zinc-900">Poojitha Arelli</span> for posting
                photos, videos, 24h stories, and chatting live with friends.
              </p>

              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSigningIn ? 'Signing in...' : 'Sign in with Google to Post'}
              </button>
            </div>

            {/* Club Spaces Quick List */}
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-500">Suggested Club Lounges</h2>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
                >
                  Open All
                </button>
              </div>

              <div className="space-y-3">
                {[
                  {
                    name: 'Midnight Cinema Lounge',
                    sub: 'Watch Party · Live film chat',
                    img: CLUB_IMAGES.cinemaNight,
                  },
                  {
                    name: 'Vinyl & Late-Night Beats',
                    sub: 'Music Lounge · Album shares',
                    img: CLUB_IMAGES.musicSession,
                  },
                  {
                    name: 'Tabletop & Trivia Hub',
                    sub: 'Game Night · Co-op hangouts',
                    img: CLUB_IMAGES.gameNight,
                  },
                ].map((room) => (
                  <div key={room.name} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SafeImage
                        src={room.img}
                        alt={room.name}
                        variant="avatar"
                        className="w-9 h-9 rounded-full object-cover border border-zinc-200"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 truncate">{room.name}</p>
                        <p className="text-[11px] text-zinc-500 truncate">{room.sub}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="text-xs font-semibold text-[#E14B32] hover:text-[#B9321C] shrink-0 cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Quiet Instagram-style Sidebar Footer */}
            <footer className="px-1 text-[11px] text-zinc-400 space-y-1">
              <p>Friends Club · Created by Poojitha Arelli</p>
              <p>Photos · Videos · 24h Stories · Real-Time Chat</p>
            </footer>
          </aside>
        </div>
      </main>

      {/* Photo Lightbox */}
      {lightboxMedia ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxMedia.title}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxMedia(null)}
            className="absolute top-4 right-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"
            aria-label="Close photo"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="max-w-2xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl">
            <div className="bg-black max-h-[65vh] flex items-center justify-center">
              <SafeImage
                src={lightboxMedia.mediaUrl}
                alt={lightboxMedia.title}
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <p className="text-xs text-zinc-500">
                {lightboxMedia.author} (@{lightboxMedia.handle})
              </p>
              <h3 className="font-display text-lg font-bold text-zinc-900">
                {lightboxMedia.title}
              </h3>
              <p className="text-sm text-zinc-700 leading-relaxed">{lightboxMedia.caption}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
