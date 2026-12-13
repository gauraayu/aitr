import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import helmet from 'helmet';
import cors from 'cors';
import path from 'node:path';
import mongoose from 'mongoose';
import { config } from './config.js';
import { loadUser } from './lib/auth.js';
import { errorHandler, HttpError } from './lib/http.js';
import { authRouter } from './routes/auth.js';
import { adminRouter } from './routes/admin.js';
import { classroomRouter } from './routes/classrooms.js';
import { studentRouter } from './routes/students.js';
import { questionRouter } from './routes/questions.js';
import { assessmentRouter } from './routes/assessments.js';
import { examRouter } from './routes/exam.js';
import { liveRouter } from './routes/live.js';
import { resultsRouter } from './routes/results.js';
import { reportsRouter } from './routes/reports.js';
import { notificationRouter } from './routes/notifications.js';
import { leaderboardRouter } from './routes/leaderboard.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.webOrigin, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  const sessionMiddleware = session({
    name: 'aitr.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    // touchAfter: refresh an unchanged session in the database at most every 10 minutes (one write less per request)
    store: MongoStore.create({ client: mongoose.connection.getClient() as any, collectionName: 'sessions', ttl: 12 * 3600, touchAfter: 600 }),
    cookie: { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: 12 * 3600 * 1000 },
  });
  app.use(sessionMiddleware);
  app.use(loadUser);

  // CSRF defence for cookie sessions: state-changing requests must carry a custom header
  // (cross-site forms cannot set it, and CORS blocks it for foreign origins).
  app.use((req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('x-requested-with') !== 'aitr-portal') return next(new HttpError(403, 'Missing CSRF header', 'CSRF'));
    next();
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'aitr-portal-api', db: mongoose.connection.readyState === 1 }));
  app.get('/api/config/public', (_req, res) => res.json({ ok: true, data: { demoAccounts: config.enableDemoAccounts, sebEnabled: config.sebEnabled } }));
  app.use('/uploads', express.static(path.resolve(config.uploadDir), { maxAge: '7d', fallthrough: false }));
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/classrooms', classroomRouter);
  app.use('/api/students', studentRouter);
  app.use('/api/questions', questionRouter);
  app.use('/api/assessments', assessmentRouter);
  app.use('/api/exam', examRouter);
  app.use('/api/live', liveRouter);
  app.use('/api/results', resultsRouter);
  app.use('/api/leaderboard', leaderboardRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found', 'NOT_FOUND')));
  app.use(errorHandler);
  return { app, sessionMiddleware };
}