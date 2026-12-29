import { requireSupabaseClient } from '../lib/supabase';
import type { ContactMessage, Feedback } from '../types';
import { getMediaRecord, uploadValidatedImage } from './mediaStore';
import { emitTopic } from './storage';

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function mapFeedback(row: Record<string, unknown>): Feedback {
  const profRaw = row.profiles as { name?: string } | { name?: string }[] | null | undefined;
  const prof = Array.isArray(profRaw) ? profRaw[0] : profRaw;
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    userId: String(row.user_id),
    userName: prof?.name ?? 'Customer',
    rating: Number(row.rating ?? 5),
    comment: String(row.comment ?? ''),
    photoMediaId: row.photo_upload_id ? String(row.photo_upload_id) : undefined,
    stage: row.stage === 'DELIVERED' ? 'delivered' : 'confirmation',
    createdAt: String(row.created_at),
  };
}

export async function getAllFeedback(): Promise<Feedback[]> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('feedback')
    .select('id, order_id, user_id, rating, comment, photo_upload_id, stage, created_at, profiles(name)')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapFeedback(r as unknown as Record<string, unknown>));
}

export async function getFeedbackForOrder(orderId: string): Promise<Feedback[]> {
  if (!isUuid(orderId)) return [];
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('feedback')
    .select('id, order_id, user_id, rating, comment, photo_upload_id, stage, created_at, profiles(name)')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });
  if (error) return [];
  return (data ?? []).map((r) => mapFeedback(r as unknown as Record<string, unknown>));
}

export async function submitFeedback(input: Omit<Feedback, 'id' | 'createdAt'>): Promise<Feedback> {
  const sb = requireSupabaseClient();
  let photoUploadId: string | null = null;
  if (input.photoMediaId) {
    if (isUuid(input.photoMediaId)) {
      photoUploadId = input.photoMediaId;
    } else {
      const rec = await getMediaRecord(input.photoMediaId);
      if (rec?.blob) {
        const uploaded = await uploadValidatedImage(rec.blob, 'FEEDBACK_PHOTO');
        photoUploadId = uploaded.id;
      }
    }
  }

  const { data, error } = await sb
    .from('feedback')
    .insert({
      order_id: input.orderId,
      user_id: input.userId,
      rating: input.rating,
      comment: input.comment.trim(),
      photo_upload_id: photoUploadId,
      stage: input.stage === 'delivered' ? 'DELIVERED' : 'CONFIRMATION',
    })
    .select('id, order_id, user_id, rating, comment, photo_upload_id, stage, created_at')
    .single();
  if (error || !data) throw new Error(error?.message || 'Could not submit feedback.');

  emitTopic('feedback');
  return {
    id: data.id,
    orderId: data.order_id,
    userId: data.user_id,
    userName: input.userName,
    rating: data.rating,
    comment: data.comment,
    photoMediaId: data.photo_upload_id ?? undefined,
    stage: data.stage === 'DELIVERED' ? 'delivered' : 'confirmation',
    createdAt: data.created_at,
  };
}

export async function submitContactMessage(
  input: Omit<ContactMessage, 'id' | 'createdAt'>
): Promise<ContactMessage> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('contact_messages')
    .insert({
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      subject: input.subject.trim(),
      message: input.message.trim(),
    })
    .select('id, name, email, subject, message, created_at')
    .single();
  if (error || !data) throw new Error(error?.message || 'Could not send message.');

  return {
    id: data.id,
    name: data.name,
    email: data.email,
    subject: data.subject,
    message: data.message,
    createdAt: data.created_at,
  };
}
