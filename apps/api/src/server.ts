import http from 'node:http';
import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { initSocket } from './realtime/socket.js';
import { startJobs, stopJobs } from './jobs/queue.js';
import { startSweeper } from './lib/examService.js';
import { User } from './models/index.js';

async function main() {
  await mongoose.connect(config.mongoUri, { maxPoolSize: 50 });
  await mongoose.connection.syncIndexes().catch((e) => console.warn('[db] index sync:', e.message));
  if (!config.enableDemoAccounts) {
    const n = await User.updateMany({ isDemo: true, active: true }, { $set: { active: false } });
    if (n.modifiedCount) console.log(`[security] ${n.modifiedCount} demo accounts disabled (ENABLE_DEMO_ACCOUNTS is off)`);
  } else {
    await User.updateMany({ isDemo: true }, { $set: { active: true } });
  }
  await startJobs();
  startSweeper();
  const { app, sessionMiddleware } = createApp();
  const server = http.createServer(app);
  initSocket(server, sessionMiddleware);
  server.listen(config.port, () => console.log(`[api] listening on :${config.port} (${config.env})`));
  const shutdown = async () => {
    server.close();
    await stopJobs();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
