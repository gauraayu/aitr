import 'dotenv/config';
import http from 'node:http';
import crypto from 'node:crypto';
import { Server } from 'socket.io';

/**
 * AITR Camera / Video Server (Phase 2) — WebRTC signalling + ICE (STUN/TURN) configuration.
 * Video flows peer-to-peer (student → teacher) so the server carries almost no bandwidth.
 * Only students who are flagged (or that the teacher asks for) start streaming in FLAGGED_ONLY mode.
 * Auth: short-lived HMAC tokens issued by the main portal (shared secret, no shared database).
 * Scale-out: move to its own VPS by changing MEDIA_URL in the portal; add a TURN server (coturn) for strict networks,
 * or swap for an SFU such as LiveKit when one teacher must watch very many streams.
 */
const PORT = Number(process.env.PORT ?? 4200);
const SECRET = process.env.MEDIA_SHARED_SECRET ?? 'dev-media-secret';
const ORIGINS = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',');
const ICE = JSON.parse(process.env.ICE_SERVERS_JSON ?? '[{"urls":"stun:stun.l.google.com:19302"}]');

function verify(token: string): any | null {
  const [body, sig] = String(token ?? '').split('.');
  if (!body || !sig) return null;
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (expect.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(sig))) return null;
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (!p.exp || p.exp < Date.now() / 1000) return null;
  return p;
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'aitr-media', publishers: publishers.size, viewers: io.engine.clientsCount }));
    return;
  }
  res.writeHead(404).end();
});
const io = new Server(server, { cors: { origin: ORIGINS, credentials: true }, path: '/media.io' });
// room -> attemptId:kind -> socketId
const publishers = new Map<string, { socketId: string; room: string; attemptId: string; kind: string }>();

io.use((socket, next) => {
  const p = verify(socket.handshake.auth?.token);
  if (!p) return next(new Error('UNAUTHORIZED'));
  socket.data.p = p;
  next();
});

io.on('connection', (socket) => {
  const p = socket.data.p;
  const room = `room:${p.room}`;
  socket.emit('ice', ICE);
  if (p.role === 'viewer') {
    socket.join(`${room}:viewers`);
    socket.emit('publishers', [...publishers.values()].filter((x) => x.room === p.room).map(({ attemptId, kind }) => ({ attemptId, kind })));
    // viewer asks a publisher for an offer
    socket.on('want', ({ attemptId, kind }) => {
      const pub = publishers.get(`${p.room}:${attemptId}:${kind}`);
      if (pub) io.to(pub.socketId).emit('want', { viewer: socket.id, kind });
    });
  }
  if (p.role === 'publisher') {
    socket.on('publish', ({ kind }) => {
      if (!['camera', 'screen'].includes(kind)) return;
      publishers.set(`${p.room}:${p.attemptId}:${kind}`, { socketId: socket.id, room: p.room, attemptId: p.attemptId, kind });
      io.to(`${room}:viewers`).emit('publisher_up', { attemptId: p.attemptId, kind });
    });
    socket.on('unpublish', ({ kind }) => {
      publishers.delete(`${p.room}:${p.attemptId}:${kind}`);
      io.to(`${room}:viewers`).emit('publisher_down', { attemptId: p.attemptId, kind });
    });
  }
  // relay SDP / ICE between the two peers only
  socket.on('signal', ({ to, data }) => {
    const target = io.sockets.sockets.get(to);
    if (!target) return;
    const tp = target.data.p;
    if (tp.room !== p.room || tp.role === p.role) return; // only publisher<->viewer in the same exam
    target.emit('signal', { from: socket.id, attemptId: p.attemptId, data });
  });
  socket.on('disconnect', () => {
    for (const [k, v] of publishers) if (v.socketId === socket.id) {
      publishers.delete(k);
      io.to(`room:${v.room}:viewers`).emit('publisher_down', { attemptId: v.attemptId, kind: v.kind });
    }
  });
});

server.listen(PORT, () => console.log(`[media] signalling on :${PORT}`));
