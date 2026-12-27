import { useEffect, useState } from 'react';
import { getMediaObjectUrl } from '../services/mediaStore';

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

    getMediaObjectUrl(mediaId)
      .then((res) => {
        if (cancelled) {
          if (res) URL.revokeObjectURL(res);
          return;
        }
        objectUrl = res;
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
