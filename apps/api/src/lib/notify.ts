import { Notification } from '../models/index.js';
import { emitUser } from '../realtime/io.js';

/** Creates an in-app notification. With dedupeKey, repeated alerts for the same unresolved incident are not duplicated. */
export async function notify(userId: unknown, n: { type: string; title: string; body?: string; link?: string; dedupeKey?: string }) {
  try {
    const doc = n.dedupeKey
      ? await Notification.findOneAndUpdate(
          { userId, dedupeKey: n.dedupeKey },
          { $setOnInsert: { userId, ...n, read: false } },
          { upsert: true, new: true, includeResultMetadata: true },
        ).then((r: any) => (r?.lastErrorObject?.updatedExisting ? null : r?.value))
      : await Notification.create({ userId, ...n });
    if (doc) emitUser(userId, 'notification', doc);
  } catch (e: any) {
    if (e?.code !== 11000) console.error('notify failed', e);
  }
}
