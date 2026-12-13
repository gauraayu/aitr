import { Router } from 'express';
import { Notification } from '../models/index.js';
import { ah, ok, oid, paging } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';

export const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get(
  '/',
  ah(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const f: any = { userId: oid(req.user!.id) };
    if (req.query.unread === 'true') f.read = false;
    if (req.query.type) f.type = String(req.query.type);
    const [items, total, unread] = await Promise.all([
      Notification.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Notification.countDocuments(f),
      Notification.countDocuments({ userId: oid(req.user!.id), read: false }),
    ]);
    ok(res, { items, total, unread, page, limit });
  }),
);

notificationRouter.post(
  '/read',
  ah(async (req, res) => {
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const f: any = { userId: oid(req.user!.id) };
    if (ids.length) f._id = { $in: ids.map((i) => oid(i)) };
    const r = await Notification.updateMany(f, { $set: { read: true } });
    ok(res, { updated: r.modifiedCount });
  }),
);
