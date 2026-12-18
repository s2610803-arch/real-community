import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { ImageOff } from 'lucide-react';
import { db } from '../firebase';

const mediaMemoryCache = new Map<string, string>();

interface PostMediaImageProps {
  imageUrl?: string;
  mediaId?: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export const PostMediaImage: React.FC<PostMediaImageProps> = ({
  imageUrl,
  mediaId,
  alt,
  className = '',
  onClick,
}) => {
  const [resolvedSrc, setResolvedSrc] = useState<string>(imageUrl || '');
  const [loading, setLoading] = useState<boolean>(!imageUrl && !!mediaId);
  const [broken, setBroken] = useState<boolean>(false);

  useEffect(() => {
    setBroken(false);
    if (imageUrl) {
      setResolvedSrc(imageUrl);
      setLoading(false);
      return;
    }

    if (!mediaId) {
      setResolvedSrc('');
      setLoading(false);
      return;
    }

    const cached = mediaMemoryCache.get(mediaId);
    if (cached) {
      setResolvedSrc(cached);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    void getDoc(doc(db, 'post_media', mediaId))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const dataUrl = String(snap.data().dataUrl || '');
          if (dataUrl) {
            mediaMemoryCache.set(mediaId, dataUrl);
            setResolvedSrc(dataUrl);
          } else {
            setBroken(true);
          }
        } else {
          setBroken(true);
        }
      })
      .catch(() => {
        if (!cancelled) setBroken(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, mediaId]);

  if (!imageUrl && !mediaId) return null;

  if (loading) {
    return (
      <div
        className={`w-full h-52 rounded-xl bg-slate-100 animate-pulse flex items-center justify-center text-xs text-slate-400 ${className}`}
      >
        사진 불러오는 중...
      </div>
    );
  }

  if (broken || !resolvedSrc) {
    return (
      <div
        className={`w-full h-40 rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-400 ${className}`}
      >
        <ImageOff className="h-5 w-5" />
        <span>첨부된 사진을 불러올 수 없습니다</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setBroken(true)}
      onClick={onClick}
      className={`w-full rounded-xl object-cover bg-slate-100 border border-slate-200/80 ${
        onClick ? 'cursor-zoom-in' : ''
      } ${className}`}
    />
  );
};
