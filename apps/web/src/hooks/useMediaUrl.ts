import { useEffect, useState } from 'react';
import { getMediaObjectUrl, getSignedMediaUrl } from '../services/mediaStore';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useMediaUrl(mediaId?: string): { url: string | null; loading: boolean } {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!mediaId) {
      setUrl(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);

    const resolver = UUID_RE.test(mediaId)
      ? getSignedMediaUrl(mediaId)
      : getMediaObjectUrl(mediaId);

    resolver
      .then((res) => {
        if (cancelled) {
          if (res && !UUID_RE.test(mediaId)) URL.revokeObjectURL(res);
          return;
        }
        if (res && !UUID_RE.test(mediaId)) objectUrl = res;
        setUrl(res);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);

  return { url, loading };
}
