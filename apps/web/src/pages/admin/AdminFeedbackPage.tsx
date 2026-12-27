import { useEffect, useState } from 'react';
import { getAllFeedback } from '../../services/feedbackService';
import { subscribeTopic } from '../../services/storage';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { StarRating } from '../../components/ui';
import { formatDate } from '../../utils/dates';
import type { Feedback } from '../../types';

function FeedbackThumb({ mediaId }: { mediaId?: string }) {
  const { url } = useMediaUrl(mediaId);
  if (!url) return null;
  return <img src={url} alt="Customer feedback" className="mt-3 h-24 w-24 rounded-xl object-cover border border-[#E5DBD6]" />;
}

export default function AdminFeedbackPage() {
  const [items, setItems] = useState<Feedback[]>([]);

  const load = async () => {
    setItems(await getAllFeedback());
  };

  useEffect(() => {
    void load();
    return subscribeTopic('feedback', () => void load());
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#2B171B]">Customer Feedback</h1>
        <p className="mt-1 text-sm text-[#7A666C]">
          Ratings and love notes submitted on confirmation and post-delivery screens.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {items.map((fb) => (
          <article
            key={fb.id}
            className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-[#2B171B]">{fb.userName}</p>
                <p className="font-mono text-[11px] text-[#7A666C]">
                  {fb.orderId} · {fb.stage}
                </p>
              </div>
              <StarRating value={fb.rating} readonly size="sm" />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#4A3B3F]">{fb.comment}</p>
            <FeedbackThumb mediaId={fb.photoMediaId} />
            <p className="mt-3 text-[11px] text-[#8F7177]">{formatDate(fb.createdAt)}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
