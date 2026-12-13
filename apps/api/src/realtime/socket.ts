import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { RequestHandler } from 'express';
import { User, Attempt, Assessment } from '../models/index.js';
import { setIO, rooms, emitStaff } from './io.js';
import { config } from '../config.js';
import { isAdmin, sameInstitution } from '../lib/auth.js';
import { recordEvent, pushRow } from '../lib/examService.js';
import { FINAL_STATUSES } from '../models/exam.js';

/**
 * Authenticated Socket.IO: the HTTP session cookie is required; every room join is authorised server-side.
 * Rooms: exam:<id>:staff (teacher/admin), exam:<id>:students, attempt:<id>, user:<id>.
 */
export function initSocket(server: HttpServer, sessionMiddleware: RequestHandler) {
  const io = new Server(server, { cors: { origin: config.webOrigin, credentials: true }, path: '/socket.io', pingInterval: 10000, pingTimeout: 8000 });
  io.engine.use(sessionMiddleware as any);
  setIO(io);

  io.use(async (socket, next) => {
    const sess = (socket.request as any).session;
    if (!sess?.userId) return next(new Error('UNAUTHENTICATED'));
    const u: any = await User.findById(sess.userId).select('name role institutionId active currentSessionId').lean();
    if (!u?.active) return next(new Error('UNAUTHENTICATED'));
    if (u.role === 'STUDENT' && u.currentSessionId && sess.sid !== u.currentSessionId) return next(new Error('SESSION_REPLACED'));
    socket.data.user = { id: String(u._id), role: u.role, institutionId: String(u.institutionId), name: u.name };
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(rooms.user(user.id));

    socket.on('watch_exam', async (assessmentId: string, ack?: (r: any) => void) => {
      try {
        const as: any = await Assessment.findById(assessmentId).select('teacherId institutionId').lean();
        const allowed = as && sameInstitution(user, as.institutionId) && (isAdmin(user) || String(as.teacherId) === user.id);
        if (!allowed) return ack?.({ ok: false, error: 'FORBIDDEN' });
        socket.join(rooms.staff(assessmentId));
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false });
      }
    });
    socket.on('unwatch_exam', (assessmentId: string) => socket.leave(rooms.staff(assessmentId)));

    socket.on('join_attempt', async (attemptId: string, ack?: (r: any) => void) => {
      try {
        const a: any = await Attempt.findById(attemptId);
        if (!a || String(a.studentId) !== user.id) return ack?.({ ok: false, error: 'FORBIDDEN' });
        socket.join(rooms.attempt(attemptId));
        socket.join(rooms.students(String(a.assessmentId)));
        socket.data.attemptId = attemptId;
        if (!FINAL_STATUSES.includes(a.status)) {
          const wasOffline = a.connection === 'OFFLINE';
          a.connection = 'ONLINE';
          a.lastHeartbeatAt = new Date();
          await a.save();
          if (wasOffline && !a.isPreview) {
            const as = await Assessment.findById(a.assessmentId).select('teacherId').lean();
            await recordEvent(a, as, { type: 'CONNECTION', message: `${user.name} reconnected`, severity: 'INFO' });
            emitStaff(a.assessmentId, 'student_reconnected', { attemptId });
          }
          await pushRow(a._id, a.assessmentId);
        }
        ack?.({ ok: true, serverNow: Date.now() });
      } catch {
        ack?.({ ok: false });
      }
    });

    socket.on('heartbeat', async (p: { lastActivityAt?: number } = {}, ack?: (r: any) => void) => {
      const id = socket.data.attemptId;
      if (id) await Attempt.updateOne({ _id: id, studentId: user.id }, { $set: { lastHeartbeatAt: new Date(), connection: 'ONLINE', ...(p.lastActivityAt ? { lastActivityAt: new Date(Math.min(Date.now(), p.lastActivityAt)) } : {}) } });
      ack?.({ serverNow: Date.now() });
    });

    socket.on('disconnect', async () => {
      const id = socket.data.attemptId;
      if (!id) return;
      // Other tabs of the same attempt may still be connected
      const still = (await io.in(rooms.attempt(id)).fetchSockets()).some((s) => s.data.user?.id === user.id);
      if (still) return;
      const a: any = await Attempt.findById(id);
      if (!a || FINAL_STATUSES.includes(a.status) || a.isPreview) return;
      a.connection = 'OFFLINE';
      a.counters.disconnects = (a.counters.disconnects ?? 0) + 1;
      await a.save();
      const as = await Assessment.findById(a.assessmentId).select('teacherId').lean();
      // Disconnection is recorded as a connection issue, never as a full-screen violation.
      await recordEvent(a, as, { type: 'CONNECTION', message: `${user.name} disconnected from the examination`, severity: 'MEDIUM' });
      emitStaff(a.assessmentId, 'student_disconnected', { attemptId: id });
      await pushRow(a._id, a.assessmentId);
    });
  });
  return io;
}
