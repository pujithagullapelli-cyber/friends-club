import React from 'react';
import { Play } from 'lucide-react';
import { PostMediaType } from '../types/club';
import { parseVideoSource } from '../utils/mediaUtils';
import { SafeImage } from './SafeImage';

interface MediaFrameProps {
  mediaType: PostMediaType;
  mediaUrl: string;
  title: string;
  onOpenPhoto?: () => void;
  aspectClass?: string;
}

export const MediaFrame: React.FC<MediaFrameProps> = ({
  mediaType,
  mediaUrl,
  title,
  onOpenPhoto,
  aspectClass = 'aspect-[4/3]',
}) => {
  if (mediaType === 'none' || !mediaUrl) return null;

  if (mediaType === 'photo') {
    return (
      <div
        className={`relative w-full ${aspectClass} rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100`}
      >
        {onOpenPhoto ? (
          <button
            type="button"
            onClick={onOpenPhoto}
            className="w-full h-full block cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#E14B32]"
            aria-label={`View photo: ${title}`}
          >
            <SafeImage
              src={mediaUrl}
              alt={title}
              className="w-full h-full object-cover hover:scale-[1.01] transition-transform duration-300"
              fallbackLabel={title}
            />
          </button>
        ) : (
          <SafeImage
            src={mediaUrl}
            alt={title}
            className="w-full h-full object-cover"
            fallbackLabel={title}
          />
        )}
      </div>
    );
  }

  const parsed = parseVideoSource(mediaUrl);

  if (parsed.kind === 'youtube' || parsed.kind === 'vimeo') {
    return (
      <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-zinc-200 bg-zinc-950">
        <iframe
          src={parsed.src}
          title={title}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (parsed.kind === 'direct') {
    return (
      <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-zinc-200 bg-zinc-950">
        <video
          src={parsed.src}
          controls
          playsInline
          preload="metadata"
          className="w-full h-full object-contain bg-black"
        />
      </div>
    );
  }

  return (
    <div className="w-full aspect-video rounded-xl border border-zinc-200 bg-zinc-100 flex flex-col items-center justify-center p-6 text-zinc-500">
      <Play className="w-7 h-7 mb-2 text-zinc-400" />
      <p className="text-xs font-medium">{title}</p>
    </div>
  );
};
