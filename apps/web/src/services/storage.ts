const PREFIX = 'zevora_v1_';

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`[Zevora storage] Failed to persist "${key}"`, err);
    return false;
  }
}

export function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore storage errors
  }
}

/** Small simulated async delay so loading states work cleanly and mirror a real API. */
export async function mockDelay<T>(value: T, ms = 120): Promise<T> {
  if (ms <= 0) return value;
  await new Promise((resolve) => setTimeout(resolve, ms));
  return value;
}

/** Event emitter so Admin edits broadcast live to customer views in the same tab. */
type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

export function subscribeTopic(topic: string, listener: Listener): () => void {
  if (!listeners.has(topic)) listeners.set(topic, new Set());
  listeners.get(topic)!.add(listener);
  return () => {
    listeners.get(topic)?.delete(listener);
  };
}

export function emitTopic(topic: string): void {
  listeners.get(topic)?.forEach((fn) => {
    try {
      fn();
    } catch {
      // keep notifying remaining listeners
    }
  });
}
