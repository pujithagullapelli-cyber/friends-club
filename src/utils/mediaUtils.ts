import { BLUEPRINT_LIMITS } from '../types/club';

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1080,
  maxCharLength = 520_000
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas compression is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const quality of [0.82, 0.7, 0.56, 0.42]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= maxCharLength) {
        return dataUrl;
      }
    }

    // Fallback: shrink dimensions further if still large
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(targetW * 0.65));
    smallCanvas.height = Math.max(1, Math.round(targetH * 0.65));
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      const smaller = smallCanvas.toDataURL('image/jpeg', 0.65);
      if (smaller.length <= maxCharLength) return smaller;
    }

    throw new Error('Image is still too large after compression. Please pick a smaller photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function readVideoAsDataUrl(file: File): Promise<string> {
  const maxRawBytes = 520 * 1024; // ~700KB base64 string, safely below 1MB Firestore document limit
  if (file.size > maxRawBytes) {
    throw new Error(
      'Uploaded video clips must be under 500 KB, or paste an HTTPS / YouTube / Vimeo video link instead.'
    );
  }

  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result || result.length > BLUEPRINT_LIMITS.MEDIA_URL_MAX) {
        reject(new Error('Video exceeds maximum allowed size.'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Unable to read the selected video file.'));
    reader.readAsDataURL(file);
  });
}

export function isValidHttpOrLocalMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:video/')
  );
}

export interface VideoRenderSource {
  kind: 'direct' | 'youtube' | 'vimeo' | 'invalid';
  src: string;
}

export function parseVideoSource(rawUrl: string): VideoRenderSource {
  const url = rawUrl.trim();
  if (!url) return { kind: 'invalid', src: '' };

  if (url.startsWith('data:video/')) {
    return { kind: 'direct', src: url };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return { kind: 'invalid', src: '' };
    }

    // YouTube watch / shorts / youtu.be
    if (parsed.hostname.includes('youtube.com') || parsed.hostname === 'youtu.be') {
      let videoId = '';
      if (parsed.hostname === 'youtu.be') {
        videoId = parsed.pathname.slice(1).split('/')[0] ?? '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      } else {
        videoId = parsed.searchParams.get('v') ?? '';
      }
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'youtube',
          src: `https://www.youtube.com/embed/${videoId}?rel=0`,
        };
      }
    }

    // Vimeo
    if (parsed.hostname.includes('vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
      if (/^\d+$/.test(id)) {
        return {
          kind: 'vimeo',
          src: `https://player.vimeo.com/video/${id}`,
        };
      }
    }

    return { kind: 'direct', src: url };
  } catch {
    return { kind: 'invalid', src: '' };
  }
}
