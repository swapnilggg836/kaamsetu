export interface QueuedOfflineMutation {
  id: string;
  idempotencyKey: string;
  path: string;
  method: 'POST' | 'PUT' | 'PATCH';
  body: unknown;
  createdAt: string;
  attempts: number;
}

/**
 * Enqueues a mutation deduplicated by idempotencyKey so offline retries never duplicate server records.
 */
export function enqueueOfflineMutation(
  queue: QueuedOfflineMutation[],
  item: Omit<QueuedOfflineMutation, 'attempts' | 'createdAt'>,
): QueuedOfflineMutation[] {
  if (queue.some((q) => q.idempotencyKey === item.idempotencyKey)) {
    return queue;
  }
  return [
    ...queue,
    {
      ...item,
      createdAt: new Date().toISOString(),
      attempts: 0,
    },
  ];
}

export async function flushOfflineMutations(
  queue: QueuedOfflineMutation[],
  executor: (item: QueuedOfflineMutation) => Promise<boolean>,
  maxAttempts = 5,
): Promise<{ remaining: QueuedOfflineMutation[]; syncedCount: number }> {
  const remaining: QueuedOfflineMutation[] = [];
  let syncedCount = 0;

  for (const item of queue) {
    if (item.attempts >= maxAttempts) {
      continue; // Drop permanently stale items after maxAttempts
    }
    try {
      const ok = await executor(item);
      if (ok) {
        syncedCount++;
      } else {
        remaining.push({ ...item, attempts: item.attempts + 1 });
      }
    } catch {
      remaining.push({ ...item, attempts: item.attempts + 1 });
    }
  }

  return { remaining, syncedCount };
}
