import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { Question, QuestionVersion, User } from '../models/index.js';
import { ah, ok, bad, oid, notFound, paging, escapeRegex, forbidden } from '../lib/http.js';
import { requireRole, audit, STAFF } from '../lib/auth.js';
import { questionInput, questionErrors, parseVariableSpec } from '../lib/questionValidation.js';
import { readSheet, templateWorkbook } from '../lib/sheets.js';
import { buildVariant, renderTemplate } from '../lib/variables.js';
import { runBatch, normalizeOutput, CompilerUnavailable } from '../lib/compilerClient.js';
import { config } from '../config.js';

export const questionRouter = Router();
questionRouter.use(requireRole(...STAFF));

/* ---------------- Image upload ---------------- */
const imgDir = path.resolve(config.uploadDir, 'questions');
fs.mkdirSync(imgDir, { recursive: true });
const ALLOWED = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);
const imgUpload = multer({
  storage: multer.diskStorage({
    destination: imgDir,
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + ALLOWED.get(file.mimetype)),
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.has(file.mimetype)),
});

/** Checks magic bytes so a renamed non-image cannot be stored. */
function looksLikeImage(file: string) {
  const b = fs.readFileSync(file).subarray(0, 12);
  return (
    (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) ||
    (b[0] === 0xff && b[1] === 0xd8) ||
    (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') ||
    b.subarray(0, 3).toString() === 'GIF'
  );
}

questionRouter.post(
  '/images',
  imgUpload.single('image'),
  ah(async (req, res) => {
    if (!req.file) throw bad('Upload a PNG, JPG, WEBP or GIF image up to 3 MB');
    if (!looksLikeImage(req.file.path)) {
      fs.unlinkSync(req.file.path);
      throw bad('File is not a valid image');
    }
    ok(res, { url: `/uploads/questions/${req.file.filename}` }, 201);
  }),
);

/* ---------------- List / search ---------------- */
questionRouter.get(
  '/',
  ah(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const me = oid(req.user!.id);
    const scope = String(req.query.scope ?? 'mine');
    const f: any = { institutionId: oid(req.user!.institutionId), archived: req.query.archived === 'true' };
    if (scope === 'shared') f.sharedWith = me;
    else if (scope === 'all') f.$or = [{ ownerId: me }, { sharedWith: me }];
    else f.ownerId = me;
    if (req.query.includeUnsaved !== 'true') f.savedToBank = true;
    for (const k of ['type', 'difficulty', 'subject', 'topic', 'unit', 'bank'] as const) if (req.query[k]) f[k] = String(req.query[k]);
    if (req.query.q) {
      const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
      f.$and = [{ $or: [{ title: rx }, { body: rx }, { topic: rx }, { subject: rx }] }];
    }
    const [items, total, facets] = await Promise.all([
      Question.find(f).sort({ updatedAt: -1 }).skip(skip).limit(limit).populate('ownerId', 'name').lean(),
      Question.countDocuments(f),
      Question.aggregate([
        { $match: { institutionId: oid(req.user!.institutionId), $or: [{ ownerId: me }, { sharedWith: me }], archived: false } },
        { $group: { _id: null, subjects: { $addToSet: '$subject' }, topics: { $addToSet: '$topic' }, banks: { $addToSet: '$bank' } } },
      ]),
    ]);
    ok(res, { items, total, page, limit, facets: facets[0] ?? { subjects: [], topics: [], banks: [] } });
  }),
);

async function loadOwned(req: any, write = true) {
  const q: any = await Question.findById(oid(req.params.id));
  if (!q || String(q.institutionId) !== req.user.institutionId) throw notFound('Question');
  const own = String(q.ownerId) === req.user.id;
  if (!own && !(q.sharedWith ?? []).map(String).includes(req.user.id)) throw notFound('Question');
  if (write && !own) throw forbidden('Only the owner can modify this question');
  return q;
}

questionRouter.get('/:id', ah(async (req, res) => ok(res, await loadOwned(req, false))));

questionRouter.post(
  '/',
  ah(async (req, res) => {
    const b = questionInput.parse(req.body);
    const errs = questionErrors(b);
    if (errs.length) throw bad(errs.join('; '), errs);
    const source = req.body.source === 'ON_THE_SPOT' ? 'ON_THE_SPOT' : 'BANK';
    const q = await Question.create({ ...b, imageUrl: b.imageUrl || undefined, institutionId: req.user!.institutionId, ownerId: req.user!.id, source, savedToBank: req.body.savedToBank !== false });
    await QuestionVersion.create({ questionId: q._id, version: 1, snapshot: q.toObject(), editedBy: req.user!.id });
    ok(res, q, 201);
  }),
);

questionRouter.put(
  '/:id',
  ah(async (req, res) => {
    const q = await loadOwned(req);
    const b = questionInput.parse(req.body);
    const errs = questionErrors(b);
    if (errs.length) throw bad(errs.join('; '), errs);
    q.set({ ...b, imageUrl: b.imageUrl || undefined });
    if (req.body.savedToBank !== undefined) q.savedToBank = !!req.body.savedToBank;
    q.version += 1;
    await q.save();
    // Published assessments keep their own snapshot, so editing never changes history.
    await QuestionVersion.create({ questionId: q._id, version: q.version, snapshot: q.toObject(), editedBy: req.user!.id });
    ok(res, q);
  }),
);

questionRouter.post(
  '/:id/save-to-bank',
  ah(async (req, res) => {
    const q = await loadOwned(req);
    q.savedToBank = true;
    if (req.body?.bank) q.bank = String(req.body.bank).slice(0, 120);
    await q.save();
    ok(res, q);
  }),
);

questionRouter.post(
  '/:id/duplicate',
  ah(async (req, res) => {
    const q = await loadOwned(req, false);
    const o: any = q.toObject();
    delete o._id;
    delete o.createdAt;
    delete o.updatedAt;
    const copy = await Question.create({ ...o, title: `${o.title} (copy)`, ownerId: req.user!.id, sharedWith: [], version: 1, timesUsed: 0, source: 'BANK', savedToBank: true });
    await QuestionVersion.create({ questionId: copy._id, version: 1, snapshot: copy.toObject(), editedBy: req.user!.id });
    ok(res, copy, 201);
  }),
);

questionRouter.post(
  '/:id/archive',
  ah(async (req, res) => {
    const q = await loadOwned(req);
    q.archived = req.body?.archived !== false;
    await q.save();
    ok(res, q);
  }),
);

questionRouter.post(
  '/:id/share',
  ah(async (req, res) => {
    const q = await loadOwned(req);
    const { teacherIds } = z.object({ teacherIds: z.array(z.string()).max(200) }).parse(req.body);
    const valid = await User.find({ _id: { $in: teacherIds.map((t) => oid(t)) }, role: 'TEACHER', institutionId: req.user!.institutionId }).select('_id').lean();
    q.sharedWith = valid.map((v) => v._id);
    await q.save();
    await audit(req, 'QUESTION_SHARED', { targetType: 'Question', targetId: q._id, meta: { count: valid.length } });
    ok(res, q);
  }),
);

questionRouter.get(
  '/:id/versions',
  ah(async (req, res) => {
    const q = await loadOwned(req, false);
    ok(res, await QuestionVersion.find({ questionId: q._id }).sort({ version: -1 }).lean());
  }),
);

/** Preview a variable-based question: shows what 5 different students would see. */
questionRouter.post(
  '/preview-dynamic',
  ah(async (req, res) => {
    const b = questionInput.parse(req.body);
    const errs = questionErrors(b);
    if (errs.length) throw bad(errs.join('; '), errs);
    if (!b.dynamic?.enabled) throw bad('Variables are not enabled for this question');
    const samples = Array.from({ length: 5 }, (_, i) => {
      const v = buildVariant(b, b.dynamic!.sameForAll ? 'same' : `preview-${i}-${Date.now()}`);
      return { values: v.values, text: renderTemplate(`${b.title}\n${b.body ?? ''}`.trim(), v.values), answer: v.expected };
    });
    ok(res, { samples });
  }),
);

/** Teacher can verify a coding question against its test cases using a reference solution. */
questionRouter.post(
  '/verify-code',
  ah(async (req, res) => {
    const b = z.object({ language: z.string(), source: z.string().min(1).max(50000), testCases: z.array(z.object({ input: z.string().default(''), expectedOutput: z.string().default('') })).min(1).max(50), timeLimitMs: z.number().optional(), memoryMb: z.number().optional() }).parse(req.body);
    try {
      const out = await runBatch({ language: b.language, source: b.source, inputs: b.testCases.map((t) => t.input), timeLimitMs: b.timeLimitMs, memoryMb: b.memoryMb });
      if (out.compile?.status === 'COMPILE_ERROR') return ok(res, { compileError: out.compile.compileOutput ?? out.compile.stderr });
      ok(res, { results: out.results.map((r, i) => ({ status: r.status, passed: r.status === 'OK' && normalizeOutput(r.stdout) === normalizeOutput(b.testCases[i].expectedOutput), stdout: r.stdout.slice(0, 2000), stderr: r.stderr.slice(0, 2000), timeMs: r.timeMs })) });
    } catch (e: any) {
      if (e instanceof CompilerUnavailable) throw bad(`Compiler service is not available: ${e.message}`);
      throw e;
    }
  }),
);

/* ---------------- Bulk import ---------------- */
const IMPORT_HEADERS = ['Type', 'Title', 'Description', 'Subject', 'Unit', 'Topic', 'Difficulty', 'Marks', 'Correct Answer', 'Alternative Answers', 'Case Sensitive', 'Tolerance', 'Precision', 'Explanation', 'Variables', 'Formula', 'Same Values For All', 'Languages', 'Test Inputs', 'Test Outputs', 'Hidden Tests', 'Estimated Seconds'];

questionRouter.get(
  '/import/template',
  ah(async (_req, res) => {
    const buf = await templateWorkbook(
      'Questions',
      IMPORT_HEADERS,
      [
        ['INTEGER', 'How many bits are in a byte?', '', 'Computer Fundamentals', 'Unit 1', 'Data Representation', 'EASY', 1, '8', '', '', '', '', 'A byte has 8 bits.', '', '', '', '', '', '', '', 30],
        ['NUMERICAL', 'A train covers {d} km in {t} hours. Find its speed in km/h.', '', 'Physics', 'Unit 1', 'Motion', 'EASY', 2, '', '', '', 0.01, 2, 'speed = distance / time', 'd=60..300 step 10; t=2|3|4|5', 'd/t', 'NO', '', '', '', '', 60],
        ['FILL_BLANK', 'The keyword used to define a function in Python is ____.', '', 'Python Programming', 'Unit 2', 'Functions', 'EASY', 1, 'def', '', 'YES', '', '', '', '', '', '', '', '', '', '', 30],
        ['CODING', 'Sum of two numbers', 'Read two integers and print their sum.', 'Python Programming', 'Unit 1', 'Basics', 'EASY', 5, '', '', '', '', '', '', '', '', '', 'python|c|cpp|java', '2 3 || 10 20 || -5 5', '5 || 30 || 0', 'NO || YES || YES', 300],
      ],
      [
        'Supported types: INTEGER, NUMERICAL, DECIMAL, FILL_BLANK, MULTI_BLANK, OUTPUT_PREDICTION, SHORT_ANSWER, CODING, DEBUGGING, CODE_COMPLETION, SQL, FORMULA. (No MCQ.)',
        'Alternative Answers: separate with | (pipe).',
        'Variables (different numbers per student): name=min..max step s  OR  name=v1|v2|v3  OR  name=value. Separate variables with ; and write {name} in the title/description.',
        'Formula: answer formula using the variable names, e.g. d/t. Same Values For All: YES gives every student the same numbers.',
        'MULTI_BLANK: put accepted answers per blank in Correct Answer separated by || (blank) and | (alternatives), e.g. "stack|Stack || queue".',
        'Coding: Test Inputs / Test Outputs / Hidden Tests separated by ||. Use \\n for new lines inside an input/output.',
        'SHORT_ANSWER: put the model answer in Correct Answer (evaluated manually by the teacher).',
        'SQL questions and images are best added through the portal form.',
      ],
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="question-bank-template.xlsx"');
    res.send(buf);
  }),
);

const yes = (s?: string) => /^(y|yes|true|1)$/i.test((s ?? '').trim());
const unescape = (s: string) => s.replace(/\\n/g, '\n');

export function rowToQuestion(r: Record<string, string>) {
  const type = (r.type ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const q: any = {
    type,
    title: r.title ?? '',
    body: r.description ?? '',
    subject: r.subject || undefined,
    unit: r.unit || undefined,
    topic: r.topic || undefined,
    difficulty: (r.difficulty || 'MEDIUM').toUpperCase(),
    marks: r.marks === undefined || r.marks === '' ? undefined : Number(r.marks),
    estimatedSeconds: r.estimated_seconds ? Number(r.estimated_seconds) : undefined,
    answer: {
      value: r.correct_answer ?? '',
      alternatives: (r.alternative_answers ?? '').split('|').map((s) => s.trim()).filter(Boolean),
      caseSensitive: yes(r.case_sensitive),
      tolerance: r.tolerance ? Number(r.tolerance) : undefined,
      precision: r.precision ? Number(r.precision) : undefined,
      explanation: r.explanation || undefined,
    },
  };
  if (type === 'SHORT_ANSWER') q.answer.modelAnswer = r.correct_answer;
  if (type === 'MULTI_BLANK') q.answer.blanks = (r.correct_answer ?? '').split('||').map((b) => ({ accepted: b.split('|').map((s) => s.trim()).filter(Boolean) }));
  if (r.variables) q.dynamic = { enabled: true, variables: parseVariableSpec(r.variables), formula: r.formula, sameForAll: yes(r.same_values_for_all) };
  if (['CODING', 'DEBUGGING', 'CODE_COMPLETION'].includes(type)) {
    const ins = (r.test_inputs ?? '').split('||').map((s) => unescape(s.trim()));
    const outs = (r.test_outputs ?? '').split('||').map((s) => unescape(s.trim()));
    const hid = (r.hidden_tests ?? '').split('||').map((s) => yes(s));
    q.coding = { languages: (r.languages || 'python').split('|').map((s) => s.trim().toLowerCase()).filter(Boolean), testCases: ins.filter((_, i) => ins[i] !== '' || outs[i] !== '').map((inp, i) => ({ input: inp, expectedOutput: outs[i] ?? '', hidden: hid[i] ?? false })) };
  }
  return q;
}

questionRouter.post(
  '/import',
  multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } }).single('file'),
  ah(async (req, res) => {
    if (!req.file) throw bad('Upload a file');
    const commit = req.body.commit === 'true';
    const bank = String(req.body.bank ?? 'Imported').slice(0, 120);
    const rows = await readSheet(req.file.buffer, req.file.originalname);
    if (!rows.length) throw bad('The file has no data rows');
    if (rows.length > 2000) throw bad('Maximum 2000 questions per upload');
    const existingTitles = new Set((await Question.find({ ownerId: req.user!.id, archived: false }).select('title').lean()).map((q: any) => String(q.title ?? '').trim().toLowerCase()));
    const seen = new Set<string>();
    const preview = rows.map((r, i) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      let parsed: any = null;
      try {
        const raw = rowToQuestion(r);
        if (raw.marks === undefined || !Number.isFinite(raw.marks) || raw.marks < 0) errors.push('Invalid marks');
        const p = questionInput.safeParse({ ...raw, marks: Number.isFinite(raw.marks) ? raw.marks : 0 });
        if (!p.success) errors.push(...p.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`));
        else {
          parsed = p.data;
          errors.push(...questionErrors(p.data).map((m) => (/answer|required/i.test(m) ? `Missing answer: ${m}` : m)));
        }
      } catch (e: any) {
        errors.push(e.message);
      }
      const key = (r.title ?? '').trim().toLowerCase();
      if (key && seen.has(key)) errors.push('Duplicate question in file');
      if (key && existingTitles.has(key)) warnings.push('A question with the same title already exists in your bank');
      seen.add(key);
      return { row: i + 2, type: r.type, title: r.title, marks: r.marks, errors, warnings, parsed };
    });
    if (!commit) return ok(res, { preview: preview.map(({ parsed, ...p }) => p), valid: preview.filter((p) => !p.errors.length).length, invalid: preview.filter((p) => p.errors.length).length });
    const toCreate = preview.filter((p) => !p.errors.length && !(req.body.skipDuplicates === 'true' && p.warnings.length));
    const docs = await Question.insertMany(toCreate.map((p) => ({ ...p.parsed, bank, institutionId: req.user!.institutionId, ownerId: req.user!.id, source: 'IMPORT', savedToBank: true })));
    await QuestionVersion.insertMany(docs.map((d) => ({ questionId: d._id, version: 1, snapshot: d.toObject(), editedBy: req.user!.id })));
    await audit(req, 'QUESTIONS_IMPORTED', { meta: { imported: docs.length, rows: rows.length } });
    ok(res, { imported: docs.length, skipped: rows.length - docs.length, failedRows: preview.filter((p) => p.errors.length).map((p) => ({ row: p.row, errors: p.errors })) });
  }),
);
