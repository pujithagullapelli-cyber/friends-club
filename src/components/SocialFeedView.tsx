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
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Bookmark,
  Camera,
  ChevronDown,
  ChevronUp,
  Film,
  Grid,
  Heart,
  LayoutList,
  MessageCircle,
  Search,
  Send,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALLOWED_POST_CATEGORIES,
  BLUEPRINT_LIMITS,
  clampString,
  CLUB_IMAGES,
  formatRelativeTime,
  generateSafeId,
  PostCategory,
  PostComment,
  PostMediaType,
  SocialPost,
  tsToMillis,
  UserPublic,
} from '../types/club';
import {
  compressImageToDataUrl,
  isValidHttpOrLocalMediaUrl,
  readVideoAsDataUrl,
} from '../utils/mediaUtils';
import { MediaFrame } from './MediaFrame';
import { SafeImage } from './SafeImage';
import { StoriesBar } from './StoriesBar';

interface SocialFeedViewProps {
  currentUser: UserPublic;
  focusComposerSignal: number;
  onJumpToLounges: () => void;
}

interface PostCardProps {
  post: SocialPost;
  currentUser: UserPublic;
  onDelete: (postId: string) => void;
  onJumpToLounges: () => void;
  onOpenLightbox: (post: SocialPost) => void;
}

const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUser,
  onDelete,
  onJumpToLounges,
  onOpenLightbox,
}) => {
  const [likedByMe, setLikedByMe] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [savedLocal, setSavedLocal] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  useEffect(() => {
    const likePath = `posts/${post.id}/likes/${currentUser.uid}`;
    const unsub = onSnapshot(
      doc(db, likePath),
      (snap) => setLikedByMe(snap.exists()),
      (error) => handleFirestoreError(error, OperationType.GET, likePath)
    );
    return () => unsub();
  }, [post.id, currentUser.uid]);

  useEffect(() => {
    if (!showComments) return;
    const commentsPath = `posts/${post.id}/comments`;
    const q = query(collection(db, commentsPath), where('visibility', '==', 'public'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PostComment)
          .sort((a, b) => tsToMillis(a.createdAt) - tsToMillis(b.createdAt));
        setComments(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, commentsPath)
    );
    return () => unsub();
  }, [post.id, showComments]);

  const handleToggleLike = async () => {
    if (likeBusy) return;
    setLikeBusy(true);
    const batch = writeBatch(db);
    const postRef = doc(db, 'posts', post.id);
    const likeRef = doc(db, 'posts', post.id, 'likes', currentUser.uid);

    try {
      if (likedByMe) {
        if (post.likesCount > 0) {
          batch.delete(likeRef);
          batch.update(postRef, {
            likesCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        }
      } else {
        batch.set(likeRef, {
          userId: currentUser.uid,
          postId: post.id,
          createdAt: serverTimestamp(),
        });
        batch.update(postRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/likes/${currentUser.uid}`);
    } finally {
      setLikeBusy(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = clampString(commentText, BLUEPRINT_LIMITS.COMMENT_TEXT_MAX);
    if (!text || submittingComment) return;
    setSubmittingComment(true);

    const commentId = generateSafeId('cmt');
    const batch = writeBatch(db);
    const commentRef = doc(db, 'posts', post.id, 'comments', commentId);
    const postRef = doc(db, 'posts', post.id);

    try {
      batch.set(commentRef, {
        id: commentId,
        postId: post.id,
        authorId: currentUser.uid,
        authorName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        authorHandle: currentUser.handle,
        authorAvatar: clampString(currentUser.avatarUrl, BLUEPRINT_LIMITS.AVATAR_URL_MAX),
        text,
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setCommentText('');
      setShowComments(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/comments/${commentId}`);
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <article className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
      {/* Instagram Post Header */}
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
              {post.mediaTag ? ` · ${post.mediaTag}` : ''}
            </p>
          </div>
        </div>

        {post.authorId === currentUser.uid ? (
          <button
            type="button"
            onClick={() => onDelete(post.id)}
            className="p-2 text-zinc-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            aria-label="Delete post"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {/* Edge-to-Edge Media Frame */}
      {post.mediaType !== 'none' && post.mediaUrl ? (
        <div
          className="px-0 sm:px-4"
          onDoubleClick={() => {
            if (!likedByMe) void handleToggleLike();
          }}
        >
          <MediaFrame
            mediaType={post.mediaType}
            mediaUrl={post.mediaUrl}
            title={post.title}
            aspectClass="aspect-[4/3]"
            onOpenPhoto={post.mediaType === 'photo' ? () => onOpenLightbox(post) : undefined}
          />
        </div>
      ) : null}

      {/* Action Row + Caption + Inline Comments */}
      <div className="px-4 pt-3 pb-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void handleToggleLike()}
              disabled={likeBusy}
              className={`transition-colors cursor-pointer ${
                likedByMe ? 'text-[#E14B32]' : 'text-zinc-700 hover:text-zinc-900'
              }`}
              aria-label={likedByMe ? 'Unlike post' : 'Like post'}
            >
              <Heart className={`w-5 h-5 ${likedByMe ? 'fill-[#E14B32]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
              aria-label="Toggle comments"
            >
              <MessageCircle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onJumpToLounges}
              className="text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
              aria-label="Discuss in chat lounge"
              title="Discuss in Chat Lounge"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSavedLocal((s) => !s)}
            className={`transition-colors cursor-pointer ${
              savedLocal ? 'text-zinc-900' : 'text-zinc-700 hover:text-zinc-900'
            }`}
            aria-label="Bookmark post"
          >
            <Bookmark className={`w-5 h-5 ${savedLocal ? 'fill-zinc-900' : ''}`} />
          </button>
        </div>

        <p className="text-xs font-semibold text-zinc-900 tabular-nums">
          {post.likesCount} {post.likesCount === 1 ? 'like' : 'likes'}
        </p>

        <p className="text-sm text-zinc-800 leading-relaxed whitespace-pre-wrap break-words">
          <span className="font-semibold mr-1.5">@{post.authorHandle}</span>
          <span className="font-medium text-zinc-900 mr-1.5">{post.title}</span>
          <span className="text-zinc-700">{post.content}</span>
        </p>

        {post.commentsCount > 0 ? (
          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="text-xs text-zinc-500 hover:text-zinc-800 cursor-pointer block"
          >
            {showComments
              ? 'Hide comments'
              : `View all ${post.commentsCount} ${post.commentsCount === 1 ? 'comment' : 'comments'}`}
          </button>
        ) : null}

        {showComments ? (
          <div className="pt-2 space-y-2 border-t border-zinc-100">
            {comments.length === 0 ? (
              <p className="text-xs text-zinc-500">No comments yet.</p>
            ) : (
              comments.map((cmt) => (
                <div key={cmt.id} className="flex items-start gap-2 text-xs">
                  <span className="font-semibold text-zinc-900 shrink-0">@{cmt.authorHandle}</span>
                  <span className="text-zinc-700 flex-1 break-words">{cmt.text}</span>
                  <span className="text-[11px] text-zinc-400 shrink-0">
                    {formatRelativeTime(cmt.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : null}

        <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-2 border-t border-zinc-100">
          <input
            type="text"
            maxLength={BLUEPRINT_LIMITS.COMMENT_TEXT_MAX}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add a comment..."
            className="flex-1 py-1.5 text-xs bg-transparent focus:outline-none text-zinc-800 placeholder:text-zinc-400"
          />
          {commentText.trim() ? (
            <button
              type="submit"
              disabled={submittingComment}
              className="text-xs font-semibold text-[#E14B32] hover:text-[#B9321C] disabled:opacity-50 cursor-pointer"
            >
              {submittingComment ? 'Posting...' : 'Post'}
            </button>
          ) : null}
        </form>
      </div>
    </article>
  );
};

export const SocialFeedView: React.FC<SocialFeedViewProps> = ({
  currentUser,
  focusComposerSignal,
  onJumpToLounges,
}) => {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'All' | PostCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [layoutMode, setLayoutMode] = useState<'stream' | 'grid'>('stream');
  const [lightboxPost, setLightboxPost] = useState<SocialPost | null>(null);
  const [composerOpen, setComposerOpen] = useState(true);

  const [mediaType, setMediaType] = useState<PostMediaType>('photo');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [processingMedia, setProcessingMedia] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PostCategory>('Photography');
  const [mediaTag, setMediaTag] = useState('');
  const [content, setContent] = useState('');
  const [publishing, setPublishing] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusComposerSignal > 0) {
      setComposerOpen(true);
      window.setTimeout(() => titleInputRef.current?.focus(), 60);
    }
  }, [focusComposerSignal]);

  useEffect(() => {
    if (!lightboxPost) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPost(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPost]);

  useEffect(() => {
    const q = query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SocialPost)
          .sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
        setPosts(list);
        setLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'posts')
    );
    return () => unsub();
  }, []);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (filter !== 'All' && p.category !== filter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.mediaTag.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q)
      );
    });
  }, [posts, filter, searchQuery]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    setProcessingMedia(true);
    try {
      if (mediaType === 'photo') {
        const compressed = await compressImageToDataUrl(file);
        setMediaUrl(compressed);
      } else if (mediaType === 'video') {
        const videoData = await readVideoAsDataUrl(file);
        setMediaUrl(videoData);
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to process media.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setMediaError(null);
    const cleanTitle = clampString(title, BLUEPRINT_LIMITS.POST_TITLE_MAX);
    const cleanContent = clampString(content, BLUEPRINT_LIMITS.POST_CONTENT_MAX);
    if (cleanTitle.length < BLUEPRINT_LIMITS.POST_TITLE_MIN || !cleanContent || publishing) return;

    if (mediaType !== 'none' && !isValidHttpOrLocalMediaUrl(mediaUrl)) {
      setMediaError(
        mediaType === 'photo'
          ? 'Please upload a photo or paste an HTTPS photo URL.'
          : 'Please upload a short video clip or paste an HTTPS / YouTube / Vimeo link.'
      );
      return;
    }

    setPublishing(true);
    const postId = generateSafeId('post');
    try {
      await setDoc(doc(db, 'posts', postId), {
        id: postId,
        authorId: currentUser.uid,
        authorName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        authorHandle: currentUser.handle,
        authorAvatar: clampString(currentUser.avatarUrl, BLUEPRINT_LIMITS.AVATAR_URL_MAX),
        category,
        title: cleanTitle,
        content: cleanContent,
        mediaType,
        mediaUrl: mediaType === 'none' ? '' : mediaUrl.trim(),
        mediaTag: clampString(mediaTag, BLUEPRINT_LIMITS.MEDIA_TAG_MAX),
        visibility: 'public',
        likesCount: 0,
        commentsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setMediaTag('');
      setContent('');
      setMediaUrl('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `posts/${postId}`);
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', postId));
      if (lightboxPost?.id === postId) setLightboxPost(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Main Instagram-Style Feed Column */}
      <div className="lg:col-span-8 space-y-5">
        <StoriesBar currentUser={currentUser} />

        {/* Collapsible Photo / Video / Note Composer */}
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <SafeImage
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                variant="avatar"
                fallbackLabel={currentUser.displayName}
                className="w-8 h-8 rounded-full object-cover border border-zinc-200"
              />
              <span className="text-sm font-semibold text-zinc-900">
                Share a photo, video, or moment with everyone
              </span>
            </div>
            {composerOpen ? (
              <ChevronUp className="w-4 h-4 text-zinc-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-500" />
            )}
          </button>

          {composerOpen ? (
            <form onSubmit={handleCreatePost} className="px-5 pb-5 pt-2 border-t border-zinc-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                  {(
                    [
                      { id: 'photo', label: 'Photo', icon: Camera, defaultCat: 'Photography' },
                      { id: 'video', label: 'Video', icon: Film, defaultCat: 'Reels' },
                      { id: 'none', label: 'Note', icon: Type, defaultCat: 'Hangout' },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setMediaType(mode.id);
                          setCategory(mode.defaultCat);
                          setMediaUrl('');
                          setMediaError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          mediaType === mode.id
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] text-zinc-400">Visible to everyone</span>
              </div>

              {mediaType !== 'none' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center justify-center gap-2 border border-dashed border-zinc-300 rounded-lg px-4 py-2.5 bg-[#FAF9F6] hover:border-[#E14B32] cursor-pointer transition-colors text-xs font-semibold text-zinc-800">
                      <Upload className="w-4 h-4 text-zinc-500" />
                      <span>
                        {processingMedia
                          ? 'Preparing file...'
                          : mediaType === 'photo'
                            ? 'Upload Photo from Device'
                            : 'Upload Short Video (≤ 500 KB)'}
                      </span>
                      <input
                        type="file"
                        accept={
                          mediaType === 'photo'
                            ? 'image/*'
                            : 'video/mp4,video/webm,video/quicktime'
                        }
                        onChange={(e) => void handleFileSelected(e)}
                        className="hidden"
                      />
                    </label>

                    <input
                      type="url"
                      value={mediaUrl.startsWith('data:') ? '' : mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      placeholder={
                        mediaType === 'photo'
                          ? 'Or paste HTTPS image URL'
                          : 'Or paste YouTube / Vimeo / .mp4 URL'
                      }
                      className="px-3.5 py-2 text-xs bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                    />
                  </div>

                  {mediaType === 'photo' ? (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                      <span>Quick shot:</span>
                      {[
                        { label: 'Lounge', url: CLUB_IMAGES.heroLounge },
                        { label: 'Cinema', url: CLUB_IMAGES.cinemaNight },
                        { label: 'Vinyl', url: CLUB_IMAGES.musicSession },
                        { label: 'Game Night', url: CLUB_IMAGES.gameNight },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setMediaUrl(preset.url)}
                          className="underline hover:text-zinc-900 cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {mediaUrl ? (
                    <div className="relative">
                      <MediaFrame
                        mediaType={mediaType}
                        mediaUrl={mediaUrl}
                        title={title || 'Post preview'}
                        aspectClass="aspect-[16/9]"
                      />
                      <button
                        type="button"
                        onClick={() => setMediaUrl('')}
                        className="absolute top-2 right-2 p-1.5 bg-black/70 text-white rounded-full hover:bg-black cursor-pointer"
                        aria-label="Remove selected media"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  ref={titleInputRef}
                  type="text"
                  required
                  minLength={BLUEPRINT_LIMITS.POST_TITLE_MIN}
                  maxLength={BLUEPRINT_LIMITS.POST_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title (e.g., Sunset from tonight’s walk)"
                  className="sm:col-span-2 px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PostCategory)}
                  className="px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                >
                  {ALLOWED_POST_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={2}
                required
                maxLength={BLUEPRINT_LIMITS.POST_CONTENT_MAX}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write a caption..."
                className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32] resize-none"
              />

              {mediaError ? (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {mediaError}
                </p>
              ) : null}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.MEDIA_TAG_MAX}
                  value={mediaTag}
                  onChange={(e) => setMediaTag(e.target.value)}
                  placeholder="Optional location, song, or film tag"
                  className="flex-1 px-3.5 py-2 text-xs bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                />
                <button
                  type="submit"
                  disabled={publishing || processingMedia || title.trim().length < 2 || !content.trim()}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {publishing ? 'Sharing...' : 'Share Post'}
                </button>
              </div>
            </form>
          ) : null}
        </div>

        {/* Filter, Search & Stream / Grid Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-zinc-200/60 rounded-lg overflow-x-auto">
            {(['All', ...ALLOWED_POST_CATEGORIES] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-48">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search posts..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
              />
            </div>

            <div className="flex items-center p-1 bg-zinc-200/60 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setLayoutMode('stream')}
                className={`p-1.5 rounded-md cursor-pointer ${
                  layoutMode === 'stream' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
                }`}
                aria-label="Stream view"
              >
                <LayoutList className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('grid')}
                className={`p-1.5 rounded-md cursor-pointer ${
                  layoutMode === 'grid' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
                }`}
                aria-label="Explore grid view"
              >
                <Grid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Feed Stream or 3-Column Gallery Grid */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 bg-white border border-zinc-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center space-y-2">
            <p className="font-display text-lg font-semibold text-zinc-900">
              {posts.length === 0 ? 'Share the first public photo or video' : 'No matching posts'}
            </p>
            <p className="text-sm text-zinc-500">
              {posts.length === 0
                ? 'Upload a photo, share a video clip, or post a story above for everyone in the club.'
                : 'Try switching categories or clearing your search.'}
            </p>
          </div>
        ) : layoutMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
            {filteredPosts.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => setLightboxPost(post)}
                className="group relative aspect-square rounded-lg overflow-hidden border border-zinc-200 bg-white text-left cursor-pointer"
              >
                {post.mediaType === 'photo' && post.mediaUrl ? (
                  <SafeImage
                    src={post.mediaUrl}
                    alt={post.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    fallbackLabel={post.title}
                  />
                ) : (
                  <div className="w-full h-full p-4 flex flex-col justify-between bg-[#FAF9F6]">
                    <span className="text-[11px] font-medium text-zinc-500">
                      {post.mediaType === 'video' ? 'Video Reel' : post.category}
                    </span>
                    <p className="font-display text-sm font-semibold text-zinc-900 line-clamp-3">
                      {post.title}
                    </p>
                    <span className="text-[11px] text-zinc-500 truncate">@{post.authorHandle}</span>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-3 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between text-xs text-white">
                  <span className="truncate font-medium">@{post.authorHandle}</span>
                  <span className="tabular-nums shrink-0">{post.likesCount} ♥</span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {filteredPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                onDelete={(id) => void handleDeletePost(id)}
                onJumpToLounges={onJumpToLounges}
                onOpenLightbox={(p) => setLightboxPost(p)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Right Instagram Sidebar */}
      <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <SafeImage
              src={currentUser.avatarUrl}
              alt={currentUser.displayName}
              variant="avatar"
              fallbackLabel={currentUser.displayName}
              className="w-12 h-12 rounded-full object-cover border border-zinc-200"
            />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-zinc-900 truncate">
                {currentUser.displayName}
              </p>
              <p className="text-xs text-zinc-500 truncate">
                @{currentUser.handle} · {currentUser.favoriteGenre}
              </p>
            </div>
          </div>
          {currentUser.statusText ? (
            <p className="text-xs text-zinc-700 pt-3 border-t border-zinc-100">
              {currentUser.statusText}
            </p>
          ) : null}
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-zinc-900">
            Friends Club · Lite Instagram
          </h3>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Double-tap photos to like, share 24h stories, or jump into live chat lounges with
            friends.
          </p>
          <div className="pt-2 border-t border-zinc-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Public posts</span>
              <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                {posts.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Creator</span>
              <span className="font-medium text-zinc-900">Poojitha Arelli</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Fullscreen Post Lightbox */}
      {lightboxPost ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPost.title}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxPost(null)}
            className="absolute top-4 right-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"
            aria-label="Close lightbox"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl">
            {lightboxPost.mediaType !== 'none' && lightboxPost.mediaUrl ? (
              <div className="bg-black max-h-[65vh] flex items-center justify-center overflow-hidden">
                {lightboxPost.mediaType === 'photo' ? (
                  <SafeImage
                    src={lightboxPost.mediaUrl}
                    alt={lightboxPost.title}
                    className="max-h-[65vh] w-auto object-contain"
                  />
                ) : (
                  <div className="w-full">
                    <MediaFrame
                      mediaType={lightboxPost.mediaType}
                      mediaUrl={lightboxPost.mediaUrl}
                      title={lightboxPost.title}
                    />
                  </div>
                )}
              </div>
            ) : null}
            <div className="p-5 space-y-2">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-zinc-500">
                  {lightboxPost.authorName} (@{lightboxPost.authorHandle}) · {lightboxPost.category}
                </span>
                <span className="text-xs font-mono text-zinc-500 tabular-nums">
                  {lightboxPost.likesCount} likes
                </span>
              </div>
              <h3 className="font-display text-lg font-bold text-zinc-900">{lightboxPost.title}</h3>
              <p className="text-sm text-zinc-700 leading-relaxed">{lightboxPost.content}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
