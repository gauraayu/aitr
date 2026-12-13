import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import supertest from 'supertest';
import { io as ioc, type Socket } from 'socket.io-client';

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/aitr_portal_test?replicaSet=rs0';
process.env.ENABLE_DEMO_ACCOUNTS = 'false';
process.env.LOGIN_RATE_LIMIT = '1000';

export interface Ctx {
  base: string;
  server: http.Server;
  close: () => Promise<void>;
}

export async function startTestServer(): Promise<Ctx> {
  const { config } = await import('../src/config.js');
  config.mongoUri = process.env.MONGODB_URI!;
  await mongoose.connect(config.mongoUri);
  await mongoose.connection.db!.dropDatabase();
  await mongoose.connection.syncIndexes();
  const { createApp } = await import('../src/app.js');
  const { initSocket } = await import('../src/realtime/socket.js');
  const { startJobs, stopJobs } = await import('../src/jobs/queue.js');
  const { startSweeper } = await import('../src/lib/examService.js');
  await startJobs();
  const sweeper = startSweeper(1000);
  const { app, sessionMiddleware } = createApp();
  const server = http.createServer(app);
  const io = initSocket(server, sessionMiddleware);
  await new Promise<void>((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  config.webOrigin = [base];
  return {
    base,
    server,
    close: async () => {
      clearInterval(sweeper);
      io.close();
      await stopJobs();
      await new Promise((r) => server.close(r));
      await mongoose.disconnect();
    },
  };
}

/** Cookie-keeping client that always sends the CSRF header. */
export function client(base: string) {
  const agent = supertest.agent(base);
  let cookie = '';
  const wrap = (m: 'get' | 'post' | 'put' | 'patch' | 'delete') => (url: string) => {
    const r = agent[m](url).set('x-requested-with', 'aitr-portal');
    return r;
  };
  return {
    agent,
    get: wrap('get'),
    post: wrap('post'),
    put: wrap('put'),
    patch: wrap('patch'),
    del: wrap('delete'),
    async login(identifier: string, password: string) {
      const r = await agent.post('/api/auth/login').set('x-requested-with', 'aitr-portal').send({ identifier, password });
      const set = r.headers['set-cookie'] as unknown as string[] | undefined;
      if (set) cookie = set.map((c) => c.split(';')[0]).join('; ');
      return r;
    },
    cookie: () => cookie,
  };
}

export function socketFor(base: string, cookie: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioc(base, { extraHeaders: { cookie }, transports: ['websocket', 'polling'], forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
