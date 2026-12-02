import React, { useState } from 'react';
import { Film, Music, Sparkles, User } from 'lucide-react';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  variant?: 'photo' | 'avatar';
  icon?: 'cinema' | 'music' | 'lounge' | 'user';
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  variant = 'photo',
  icon = 'lounge',
}) => {
  const [failed, setFailed] = useState(false);

  const showFallback = !src || failed;

  if (showFallback) {
    const IconComponent =
      icon === 'cinema'
        ? Film
        : icon === 'music'
          ? Music
          : variant === 'avatar' || icon === 'user'
            ? User
            : Sparkles;

    if (variant === 'avatar') {
      const initials = (fallbackLabel || alt || 'FC')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('');

      return (
        <div
          className={`flex items-center justify-center bg-zinc-200 text-zinc-700 font-semibold select-none shrink-0 ${className}`}
          aria-label={alt}
        >
          {initials ? (
            <span className="text-xs tracking-tight">{initials}</span>
          ) : (
            <IconComponent className="w-4 h-4 text-zinc-500" />
          )}
        </div>
      );
    }

    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200 text-zinc-500 p-4 select-none ${className}`}
        aria-label={alt}
      >
        <IconComponent className="w-7 h-7 mb-2 text-zinc-400" />
        {fallbackLabel ? (
          <span className="text-xs font-medium text-zinc-600 text-center max-w-[18ch] truncate">
            {fallbackLabel}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
