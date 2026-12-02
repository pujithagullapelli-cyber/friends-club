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
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  Film,
  Plus,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  clampString,
  CLUB_IMAGES,
  formatRelativeTime,
  generateSafeId,
  Story,
  STORY_BACKGROUNDS,
  StoryMediaType,
  tsToMillis,
  UserPublic,
} from '../types/club';
import {
  compressImageToDataUrl,
  isValidHttpOrLocalMediaUrl,
  parseVideoSource,
  readVideoAsDataUrl,
} from '../utils/mediaUtils';
import { SafeImage } from './SafeImage';

interface StoriesBarProps {
  currentUser: UserPublic | null;
  onRequireSignIn?: () => void;
}

export const StoriesBar: React.FC<StoriesBarProps> = ({ currentUser, onRequireSignIn }) => {
  const [stories, setStories] = useState<Story[]>([]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [viewedIds, setViewedIds] = useState<Record<string, boolean>>({});

  // Create Story Modal
  const [showCreate, setShowCreate] = useState(false);
  const [mediaType, setMediaType] = useState<StoryMediaType>('photo');
  const [mediaUrl, setMediaUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [backgroundColor, setBackgroundColor] = useState<string>(STORY_BACKGROUNDS[0].hex);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [processingMedia, setProcessingMedia] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'stories'), where('visibility', '==', 'public'), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const active = snap.docs
          .map((d) => d.data() as Story)
          .filter((s) => {
            const exp = tsToMillis(s.expiresAt);
            return exp === 0 || exp > now;
          })
          .sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
        setStories(active);
      },
      (error) => {
        if (currentUser) {
          handleFirestoreError(error, OperationType.LIST, 'stories');
        }
      }
    );
    return () => unsub();
  }, [currentUser]);

  const activeStory = useMemo(
    () => (activeIndex !== null && stories[activeIndex] ? stories[activeIndex] : null),
    [activeIndex, stories]
  );

  // Increment view count once when signed-in user opens someone else's story
  useEffect(() => {
    if (!activeStory || !currentUser) return;
    if (activeStory.authorId === currentUser.uid) return;
    if (viewedIds[activeStory.id]) return;

    setViewedIds((prev) => ({ ...prev, [activeStory.id]: true }));
    void updateDoc(doc(db, 'stories', activeStory.id), {
      viewsCount: increment(1),
    }).catch(() => undefined);
  }, [activeStory, currentUser, viewedIds]);

  // Keyboard ESC and arrow navigation for Story Lightbox
  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveIndex(null);
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((idx) => (idx !== null && idx < stories.length - 1 ? idx + 1 : null));
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((idx) => (idx !== null && idx > 0 ? idx - 1 : 0));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, stories.length]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      setMediaError(err instanceof Error ? err.message : 'Unable to process media file.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || publishing) return;
    setMediaError(null);

    if (mediaType !== 'note' && !isValidHttpOrLocalMediaUrl(mediaUrl)) {
      setMediaError('Please upload a file or enter a valid HTTPS media URL.');
      return;
    }

    if (mediaType === 'note' && !caption.trim()) {
      setMediaError('Please write a short caption for your note story.');
      return;
    }

    setPublishing(true);
    const storyId = generateSafeId('story');
    const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);

    try {
      await setDoc(doc(db, 'stories', storyId), {
        id: storyId,
        authorId: currentUser.uid,
        authorName: clampString(currentUser.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        authorHandle: currentUser.handle,
        authorAvatar: clampString(currentUser.avatarUrl, BLUEPRINT_LIMITS.AVATAR_URL_MAX),
        mediaType,
        mediaUrl: mediaType === 'note' ? '' : mediaUrl.trim(),
        caption: clampString(caption, BLUEPRINT_LIMITS.STORY_CAPTION_MAX),
        backgroundColor,
        visibility: 'public',
        viewsCount: 0,
        expiresAt,
        createdAt: serverTimestamp(),
      });
      setMediaUrl('');
      setCaption('');
      setShowCreate(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `stories/${storyId}`);
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      await deleteDoc(doc(db, 'stories', storyId));
      setActiveIndex(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
    }
  };

  return (
    <section aria-label="24-Hour Stories" className="bg-white border border-zinc-200 rounded-xl p-4">
      <div className="flex items-center justify-between gap-4 mb-3">
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-sm font-bold text-zinc-900">Club Stories</h2>
          <span className="text-xs text-zinc-500">24h public highlights</span>
        </div>
        <span className="text-xs font-mono text-zinc-400 tabular-nums">
          {stories.length} active
        </span>
      </div>

      <div className="flex items-start gap-4 overflow-x-auto pb-1 club-scroll">
        {/* Add Story Button */}
        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireSignIn?.();
            } else {
              setShowCreate(true);
            }
          }}
          className="flex flex-col items-center gap-1.5 shrink-0 w-16 group cursor-pointer"
        >
          <div className="w-14 h-14 rounded-full border-2 border-dashed border-zinc-300 group-hover:border-[#E14B32] flex items-center justify-center bg-[#FAF9F6] transition-colors">
            <Plus className="w-5 h-5 text-zinc-600 group-hover:text-[#E14B32]" />
          </div>
          <span className="text-[11px] font-medium text-zinc-700 truncate w-full text-center">
            Your Story
          </span>
        </button>

        {stories.length === 0 ? (
          <div className="flex items-center h-14 px-3 text-xs text-zinc-500">
            No stories posted yet today. Share a photo, short reel, or quick note.
          </div>
        ) : (
          stories.map((story, index) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setActiveIndex(index)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-16 group cursor-pointer"
            >
              <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#E14B32] to-amber-500">
                <div className="p-0.5 rounded-full bg-white">
                  <SafeImage
                    src={
                      story.mediaType === 'photo' && story.mediaUrl
                        ? story.mediaUrl
                        : story.authorAvatar
                    }
                    alt={`${story.authorName}'s story`}
                    variant="avatar"
                    fallbackLabel={story.authorName}
                    className="w-12 h-12 rounded-full object-cover"
                  />
                </div>
              </div>
              <span className="text-[11px] font-medium text-zinc-700 group-hover:text-zinc-900 truncate w-full text-center">
                {story.authorName.split(' ')[0]}
              </span>
            </button>
          ))
        )}
      </div>

      {/* Create Story Modal */}
      {showCreate && currentUser ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-md w-full overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-zinc-900">Share to Story</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg cursor-pointer"
                aria-label="Close create story dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishStory} className="p-5 space-y-4">
              <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                {(
                  [
                    { id: 'photo', label: 'Photo', icon: Camera },
                    { id: 'video', label: 'Video', icon: Film },
                    { id: 'note', label: 'Note Card', icon: Type },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setMediaType(tab.id);
                        setMediaUrl('');
                        setMediaError(null);
                      }}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        mediaType === tab.id
                          ? 'bg-white text-zinc-900 shadow-sm'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {mediaType !== 'note' ? (
                <div className="space-y-3">
                  <label className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-zinc-300 rounded-xl p-4 bg-[#FAF9F6] hover:border-[#E14B32] cursor-pointer transition-colors">
                    <Upload className="w-5 h-5 text-zinc-500" />
                    <span className="text-xs font-semibold text-zinc-800">
                      {processingMedia
                        ? 'Preparing media...'
                        : mediaType === 'photo'
                          ? 'Upload photo from device'
                          : 'Upload short video clip (≤ 500 KB)'}
                    </span>
                    <input
                      type="file"
                      accept={mediaType === 'photo' ? 'image/*' : 'video/mp4,video/webm,video/quicktime'}
                      onChange={(e) => void handleFileChange(e)}
                      className="hidden"
                    />
                  </label>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      Or paste an HTTPS {mediaType} URL
                    </label>
                    <input
                      type="url"
                      value={mediaUrl.startsWith('data:') ? '' : mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      placeholder={
                        mediaType === 'photo'
                          ? 'https://example.com/photo.jpg'
                          : 'https://youtube.com/watch?v=... or .mp4 URL'
                      }
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32]"
                    />
                  </div>

                  {mediaType === 'photo' ? (
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                      <span>Quick backdrop:</span>
                      {[
                        { label: 'Lounge', url: CLUB_IMAGES.heroLounge },
                        { label: 'Cinema', url: CLUB_IMAGES.cinemaNight },
                        { label: 'Vinyl', url: CLUB_IMAGES.musicSession },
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

                  {mediaUrl && mediaType === 'photo' ? (
                    <div className="aspect-[4/3] rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100">
                      <SafeImage
                        src={mediaUrl}
                        alt="Story preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-zinc-700">Backdrop Color</span>
                  <div className="flex items-center gap-2">
                    {STORY_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.hex}
                        type="button"
                        onClick={() => setBackgroundColor(bg.hex)}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                          backgroundColor === bg.hex ? 'border-zinc-900 scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: bg.hex }}
                        aria-label={bg.label}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  {mediaType === 'note' ? 'Story Message' : 'Caption (optional)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.STORY_CAPTION_MAX}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="What is happening right now?"
                  className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E14B32] resize-none"
                />
              </div>

              {mediaError ? (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {mediaError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={publishing || processingMedia}
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#E14B32] hover:bg-[#C93D26] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                {publishing ? 'Sharing Story...' : 'Share Public Story (24h)'}
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* Fullscreen Story Lightbox Viewer */}
      {activeStory && activeIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Story viewer"
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            className="absolute top-4 right-4 z-20 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"
            aria-label="Close story viewer"
          >
            <X className="w-5 h-5" />
          </button>

          {activeIndex > 0 ? (
            <button
              type="button"
              onClick={() => setActiveIndex(activeIndex - 1)}
              className="hidden sm:flex absolute left-6 z-20 p-2.5 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"
              aria-label="Previous story"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          ) : null}

          <div
            className="relative w-full max-w-md h-[80vh] max-h-[720px] rounded-2xl overflow-hidden flex flex-col justify-between border border-white/15"
            style={{
              backgroundColor:
                activeStory.mediaType === 'note' ? activeStory.backgroundColor : '#09090B',
            }}
          >
            {/* Story Header */}
            <div className="relative z-10 p-4 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <SafeImage
                  src={activeStory.authorAvatar}
                  alt={activeStory.authorName}
                  variant="avatar"
                  fallbackLabel={activeStory.authorName}
                  className="w-9 h-9 rounded-full object-cover border border-white/30"
                />
                <div className="min-w-0 text-white">
                  <p className="text-xs font-semibold truncate">{activeStory.authorName}</p>
                  <p className="text-[11px] text-white/75 truncate">
                    @{activeStory.authorHandle} · {formatRelativeTime(activeStory.createdAt)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-mono text-white/80 tabular-nums">
                  <Eye className="w-3.5 h-3.5" />
                  {activeStory.viewsCount}
                </span>
                {currentUser && activeStory.authorId === currentUser.uid ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteStory(activeStory.id)}
                    className="p-1.5 text-white/75 hover:text-red-400 rounded-lg cursor-pointer"
                    aria-label="Delete story"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Story Body */}
            <div className="flex-1 flex items-center justify-center overflow-hidden">
              {activeStory.mediaType === 'photo' ? (
                <SafeImage
                  src={activeStory.mediaUrl}
                  alt={activeStory.caption || activeStory.authorName}
                  className="w-full h-full object-contain"
                />
              ) : activeStory.mediaType === 'video' ? (
                (() => {
                  const parsed = parseVideoSource(activeStory.mediaUrl);
                  if (parsed.kind === 'youtube' || parsed.kind === 'vimeo') {
                    return (
                      <iframe
                        src={parsed.src}
                        title={activeStory.caption || 'Story video'}
                        className="w-full aspect-video"
                        allowFullScreen
                      />
                    );
                  }
                  return (
                    <video
                      src={parsed.src}
                      controls
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  );
                })()
              ) : (
                <div className="px-8 text-center">
                  <p className="font-display text-2xl font-bold text-white leading-snug">
                    {activeStory.caption}
                  </p>
                </div>
              )}
            </div>

            {/* Story Caption Footer */}
            {activeStory.caption && activeStory.mediaType !== 'note' ? (
              <div className="relative z-10 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
                <p className="text-sm text-white leading-relaxed">{activeStory.caption}</p>
              </div>
            ) : null}
          </div>

          {activeIndex < stories.length - 1 ? (
            <button
              type="button"
              onClick={() => setActiveIndex(activeIndex + 1)}
              className="hidden sm:flex absolute right-6 z-20 p-2.5 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"
              aria-label="Next story"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};
