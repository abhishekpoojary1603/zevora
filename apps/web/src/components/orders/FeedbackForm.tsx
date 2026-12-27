import { useRef, useState } from 'react';
import { ImagePlus, Send, Trash2 } from 'lucide-react';
import { StarRating } from '../ui';
import { saveMediaFile } from '../../services/mediaStore';
import { submitFeedback } from '../../services/feedbackService';
import { useToastStore } from '../../store/useToastStore';
import type { Feedback, User } from '../../types';

interface FeedbackFormProps {
  orderId: string;
  user: User;
  stage: 'confirmation' | 'delivered';
  onSubmitted?: (feedback: Feedback) => void;
}

export function FeedbackForm({ orderId, user, stage, onSubmitted }: FeedbackFormProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [photoMediaId, setPhotoMediaId] = useState<string | undefined>();
  const [photoFileName, setPhotoFileName] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const pushToast = useToastStore((s) => s.push);

  const handlePhoto = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast({ title: 'Please choose an image file', variant: 'error' });
      return;
    }
    try {
      const id = await saveMediaFile(file);
      setPhotoMediaId(id);
      setPhotoFileName(file.name);
      pushToast({ title: 'Feedback photo saved locally', variant: 'success' });
    } catch {
      pushToast({ title: 'Failed to save photo', variant: 'error' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) {
      pushToast({ title: 'Please write a short note', variant: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const entry = await submitFeedback({
        orderId,
        userId: user.id,
        userName: user.name,
        rating,
        comment: comment.trim(),
        photoMediaId,
        photoFileName,
        stage,
      });
      setSubmitted(true);
      onSubmitted?.(entry);
      pushToast({
        title: 'Thank you for your love note!',
        description: 'Your feedback has been saved.',
        variant: 'success',
      });
    } catch {
      pushToast({ title: 'Could not save feedback', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-3xl border border-gold/30 bg-blush/50 p-6 text-center">
        <p className="font-display text-xl font-semibold text-wine">
          Thank you for sharing!
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          Your {rating}-star review is now visible in our Admin Feedback dashboard.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-gold/25 bg-ivory-card p-5 sm:p-6">
      <div>
        <h4 className="font-display text-xl font-semibold text-wine">
          {stage === 'delivered'
            ? 'How did your loved one react?'
            : 'How was your ordering experience?'}
        </h4>
        <p className="mt-0.5 text-xs text-ink-muted">
          Leave a star rating, a quick note, and an optional photo.
        </p>
      </div>

      <div>
        <span className="label-text">Your Rating</span>
        <StarRating value={rating} onChange={setRating} size="lg" />
      </div>

      <div>
        <label htmlFor={`fb-${stage}-${orderId}`} className="label-text">
          Comment
        </label>
        <textarea
          id={`fb-${stage}-${orderId}`}
          rows={3}
          maxLength={400}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Tell us what you loved..."
          className="input-field resize-none"
        />
      </div>

      <div>
        <span className="label-text">Photo (Optional)</span>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handlePhoto(e.target.files?.[0])}
        />
        {photoMediaId ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-gold/35 bg-white px-3 py-2">
            <span className="truncate text-xs font-medium text-wine">{photoFileName}</span>
            <button
              type="button"
              onClick={() => {
                setPhotoMediaId(undefined);
                setPhotoFileName(undefined);
              }}
              className="rounded-full p-1 text-rose-700 hover:bg-rose-50"
              aria-label="Remove photo"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-full border border-dashed border-wine/30 bg-white px-4 py-2 text-xs font-medium text-wine hover:border-gold"
          >
            <ImagePlus className="h-4 w-4" />
            Attach a photo
          </button>
        )}
      </div>

      <button type="submit" disabled={submitting} className="btn-primary w-full sm:w-auto">
        <Send className="h-4 w-4" />
        {submitting ? 'Submitting...' : 'Submit Feedback'}
      </button>
    </form>
  );
}
