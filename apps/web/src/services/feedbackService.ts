import { SEED_FEEDBACK } from '../data/seed';
import type { ContactMessage, Feedback } from '../types';
import { createId } from '../utils/ids';
import { emitTopic, mockDelay, readStorage, writeStorage } from './storage';

const KEY = 'feedback';
const CONTACT_KEY = 'contact_messages';

function ensureFeedbackSeeded(): Feedback[] {
  const existing = readStorage<Feedback[] | null>(KEY, null);
  if (existing && existing.length > 0) return existing;
  writeStorage(KEY, SEED_FEEDBACK);
  return SEED_FEEDBACK;
}

export async function getAllFeedback(): Promise<Feedback[]> {
  const list = ensureFeedbackSeeded();
  return mockDelay(
    [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    70
  );
}

export async function getFeedbackForOrder(orderId: string): Promise<Feedback[]> {
  const all = await getAllFeedback();
  return all.filter((f) => f.orderId === orderId);
}

export async function submitFeedback(input: Omit<Feedback, 'id' | 'createdAt'>): Promise<Feedback> {
  const all = ensureFeedbackSeeded();
  const entry: Feedback = {
    ...input,
    id: createId('fb'),
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEY, [entry, ...all]);
  emitTopic('feedback');
  return mockDelay(entry, 140);
}

export async function submitContactMessage(
  input: Omit<ContactMessage, 'id' | 'createdAt'>
): Promise<ContactMessage> {
  const existing = readStorage<ContactMessage[]>(CONTACT_KEY, []);
  const msg: ContactMessage = {
    ...input,
    id: createId('msg'),
    createdAt: new Date().toISOString(),
  };
  writeStorage(CONTACT_KEY, [msg, ...existing]);
  return mockDelay(msg, 160);
}
