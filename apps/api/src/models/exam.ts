import { Schema, model, Types } from 'mongoose';
import { QuestionContent } from './question.js';

export const ASSESSMENT_STATUS = ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'LIVE', 'PAUSED', 'ENDED', 'CANCELLED'] as const;
export const ASSESSMENT_KINDS = [
  'QUICK',
  'DAILY',
  'WEEKLY',
  'TOPIC',
  'PRACTICAL',
  'INTERNAL',
  'PRACTICE',
  'SEMESTER',
  'CODING',
  'RANDOMIZED',
  'MID_SEM',
  'END_SEM',
  'PRACTICAL_EXAM',
  'ONLINE_EXAM',
  'PLACEMENT',
  'CONTEST',
  'ENTRANCE',
] as const;
export const RESULT_MODES = ['INSTANT', 'AFTER_END', 'AFTER_REVIEW'] as const;

const SecuritySchema = new Schema(
  {
    preset: { type: String, enum: ['STANDARD', 'STRICT', 'CUSTOM'], default: 'STRICT' },
    fullscreenRequired: { type: Boolean, default: true },
    fullscreenExitDetection: { type: Boolean, default: true },
    fullscreenGraceSeconds: { type: Number, default: 10, min: 3, max: 120 },
    autoSubmitOnFullscreenViolation: { type: Boolean, default: true },
    blockClipboard: { type: Boolean, default: true },
    tabSwitchDetection: { type: Boolean, default: true },
    focusMonitoring: { type: Boolean, default: true },
    inactivityDetection: { type: Boolean, default: true },
    inactivityMarkSec: { type: Number, default: 60 },
    inactivityNotifySec: { type: Number, default: 120 },
    inactivityFlagSec: { type: Number, default: 180 },
    // Phase 2
    webcamMonitoring: { type: Boolean, default: false },
    headMovementDetection: { type: Boolean, default: false },
    gazeDetection: { type: Boolean, default: false },
    faceMissingDetection: { type: Boolean, default: false },
    multipleFaceDetection: { type: Boolean, default: false },
    backgroundNoiseDetection: { type: Boolean, default: false },
    liveWebcam: { type: String, enum: ['OFF', 'FLAGGED_ONLY', 'ALWAYS'], default: 'OFF' },
    liveScreenShare: { type: Boolean, default: false },
    incidentSnapshots: { type: Boolean, default: false },
    requireSEB: { type: Boolean, default: false },
    sebConfigKeys: [String],
    sebBrowserExamKeys: [String],
  },
  { _id: false },
);

const AssessmentQuestionSchema = new Schema(
  {
    questionId: { type: Types.ObjectId, ref: 'Question' },
    questionVersion: Number,
    ...QuestionContent,
  },
  { _id: true },
);

const AssessmentSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true, index: true },
    teacherId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    classroomId: { type: Types.ObjectId, ref: 'Classroom', required: true, index: true },
    classSessionId: { type: Types.ObjectId, ref: 'ClassSession' },
    title: { type: String, required: true },
    description: String,
    subject: String,
    topic: String,
    kind: { type: String, enum: ASSESSMENT_KINDS, default: 'QUICK' },
    /** ASSESSMENT = regular class test (camera always off); EXAMINATION = important exam (camera features allowed). */
    mode: { type: String, enum: ['ASSESSMENT', 'EXAMINATION'], default: 'ASSESSMENT' },
    expectedStudents: Number,
    oneWayNavigation: { type: Boolean, default: false },
    leaderboard: {
      enabled: { type: Boolean, default: true },
      anonymise: { type: Boolean, default: false },
      tieBreakByTime: { type: Boolean, default: false },
    },
    status: { type: String, enum: ASSESSMENT_STATUS, default: 'DRAFT', index: true },
    version: { type: Number, default: 1 },
    questions: [AssessmentQuestionSchema],
    durationMin: { type: Number, required: true, min: 1 },
    startAt: Date,
    endAt: Date,
    totalMarks: Number,
    passMarks: Number,
    attemptLimit: { type: Number, default: 1 },
    randomizeQuestions: { type: Boolean, default: false },
    allowedLanguages: [String],
    resultMode: { type: String, enum: RESULT_MODES, default: 'AFTER_REVIEW' },
    instructions: String,
    security: { type: SecuritySchema, default: () => ({}) },
    code: {
      value: { type: String },
      enabled: { type: Boolean, default: true },
      expiresAt: Date,
      joiningClosed: { type: Boolean, default: false },
    },
    requireAdmission: { type: Boolean, default: false },
    announcements: [{ _id: false, at: Date, message: String, by: { type: Types.ObjectId, ref: 'User' } }],
    startedAt: Date,
    pausedAt: Date,
    endedAt: Date,
    isTemplate: { type: Boolean, default: false },
    publishedAt: Date,
  },
  { timestamps: true },
);
AssessmentSchema.index({ 'code.value': 1 }, { unique: true, partialFilterExpression: { 'code.value': { $type: 'string' } } });
export const Assessment = model('Assessment', AssessmentSchema);

export const ATTEMPT_STATUS = [
  'WAITING',
  'READY',
  'IN_PROGRESS',
  'SECURITY_LOCKED',
  'TEACHER_LOCKED',
  'SUBMITTED',
  'AUTO_SUBMITTED',
  'REMOVED',
] as const;
export const FINAL_STATUSES = ['SUBMITTED', 'AUTO_SUBMITTED', 'REMOVED'];

const Counter = { type: Number, default: 0 };
const AttemptSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true },
    assessmentId: { type: Types.ObjectId, ref: 'Assessment', required: true, index: true },
    classroomId: { type: Types.ObjectId, ref: 'Classroom', required: true },
    studentId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    attemptNo: { type: Number, default: 1 },
    isPreview: { type: Boolean, default: false },
    status: { type: String, enum: ATTEMPT_STATUS, default: 'WAITING', index: true },
    admitted: { type: Boolean, default: true },
    systemCheck: { passed: Boolean, at: Date, details: Schema.Types.Mixed, exception: String },
    sebVerified: Boolean,
    order: [Number],
    // per-question generated values (dynamic numericals) — expected answer stored hidden
    variants: { type: Schema.Types.Mixed, default: {} },
    variantAnswers: { type: Schema.Types.Mixed, default: {}, select: false },
    startedAt: Date,
    deadlineAt: Date,
    extraMinutes: { type: Number, default: 0 },
    currentQuestion: { type: Number, default: 0 },
    currentQuestionSince: Date,
    lastActivityAt: Date,
    lastHeartbeatAt: Date,
    connection: { type: String, enum: ['ONLINE', 'OFFLINE', 'UNKNOWN'], default: 'UNKNOWN' },
    inactive: { type: Boolean, default: false },
    lastAwayAt: Date,
    inactiveSince: Date,
    fullscreen: {
      isFull: { type: Boolean, default: false },
      violationActive: { type: Boolean, default: false },
      violationStartedAt: Date,
      deadlineAt: Date,
      eventId: { type: Types.ObjectId },
    },
    counters: {
      tabSwitches: Counter,
      watermarkTamper: Counter,
      focusLoss: Counter,
      fullscreenExits: Counter,
      clipboard: Counter,
      inactivityIncidents: Counter,
      inactivitySec: Counter,
      longestInactivitySec: Counter,
      headMovement: Counter,
      lookingAway: Counter,
      lookingAwaySec: Counter,
      faceMissing: Counter,
      multipleFaces: Counter,
      cameraAlerts: Counter,
      audio: Counter,
      warnings: Counter,
      flags: Counter,
      disconnects: Counter,
    },
    camera: { status: { type: String, default: 'OFF' }, head: String, gaze: String },
    submittedAt: Date,
    submitReason: { type: String, enum: ['STUDENT', 'TIME_UP', 'FULLSCREEN_VIOLATION', 'TEACHER_FORCE', 'EXAM_ENDED'] },
    submittedBy: { type: Types.ObjectId, ref: 'User' },
    submitNote: String,
    reopenHistory: [
      { _id: false, at: Date, by: { type: Types.ObjectId, ref: 'User' }, reason: String, previousStatus: String, previousReason: String, extraMinutes: Number },
    ],
    score: Number,
    maxScore: Number,
    evalStatus: { type: String, enum: ['NOT_STARTED', 'AUTO_DONE', 'NEEDS_MANUAL', 'REVIEWED'], default: 'NOT_STARTED' },
    resultPublished: { type: Boolean, default: false },
    publishedAt: Date,
    teacherFeedback: String,
    accommodations: { cameraExempt: Boolean, note: String },
  },
  { timestamps: true },
);
AttemptSchema.index({ assessmentId: 1, studentId: 1, attemptNo: 1 }, { unique: true });
export const Attempt = model('Attempt', AttemptSchema);

const AnswerSchema = new Schema(
  {
    attemptId: { type: Types.ObjectId, ref: 'Attempt', required: true },
    assessmentId: { type: Types.ObjectId, ref: 'Assessment', required: true, index: true },
    studentId: { type: Types.ObjectId, ref: 'User', required: true },
    qIndex: { type: Number, required: true },
    value: Schema.Types.Mixed,
    language: String,
    markedForReview: { type: Boolean, default: false },
    savedAt: Date,
    saveCount: { type: Number, default: 0 },
    timeSpentSec: { type: Number, default: 0 },
    visits: { type: Number, default: 0 },
    inactiveSec: { type: Number, default: 0 },
    marksAwarded: Number,
    maxMarks: Number,
    isCorrect: Boolean,
    autoEvaluated: Boolean,
    needsManual: Boolean,
    evalDetail: Schema.Types.Mixed,
    feedback: String,
    manualOverride: { by: { type: Types.ObjectId, ref: 'User' }, at: Date, from: Number, to: Number, reason: String },
  },
  { timestamps: true },
);
AnswerSchema.index({ attemptId: 1, qIndex: 1 }, { unique: true });
export const Answer = model('Answer', AnswerSchema);

const CodeRunSchema = new Schema(
  {
    attemptId: { type: Types.ObjectId, ref: 'Attempt', index: true },
    studentId: { type: Types.ObjectId, ref: 'User' },
    qIndex: Number,
    kind: { type: String, enum: ['RUN', 'SUBMIT', 'EVAL', 'PREVIEW'] },
    language: String,
    source: String,
    stdin: String,
    status: String,
    stdout: String,
    stderr: String,
    timeMs: Number,
    results: [Schema.Types.Mixed],
    passed: Number,
    total: Number,
    error: String,
  },
  { timestamps: true },
);
export const CodeRun = model('CodeRun', CodeRunSchema);

const CodeRevisionSchema = new Schema(
  {
    attemptId: { type: Types.ObjectId, ref: 'Attempt', required: true },
    qIndex: Number,
    language: String,
    source: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
CodeRevisionSchema.index({ attemptId: 1, qIndex: 1, createdAt: 1 });
export const CodeRevision = model('CodeRevision', CodeRevisionSchema);

export const EVENT_TYPES = [
  'JOINED',
  'SYSTEM_CHECK',
  'STARTED',
  'QUESTION_OPENED',
  'ANSWER_SAVED',
  'CODE_RUN',
  'FULLSCREEN_EXIT',
  'FULLSCREEN_RESTORED',
  'TAB_SWITCH',
  'FOCUS_LOSS',
  'CLIPBOARD',
  'INACTIVITY',
  'ACTIVITY_RESUMED',
  'HEAD_MOVEMENT',
  'GAZE',
  'FACE_MISSING',
  'MULTIPLE_FACES',
  'CAMERA',
  'AUDIO',
  'CONNECTION',
  'MULTIPLE_LOGIN',
  'SCREEN_SHARE_STOPPED',
  'PAGE_RELOAD',
  'TEACHER_WARNING',
  'TEACHER_ACTION',
  'AUTO_SUBMIT',
  'SUBMITTED',
  'WATERMARK_TAMPER',
] as const;
export const REVIEW_STATUS = ['PENDING_REVIEW', 'REVIEWED', 'DISMISSED', 'REQUIRES_ATTENTION', 'CONFIRMED_VIOLATION'] as const;

const ProctorEventSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true },
    assessmentId: { type: Types.ObjectId, ref: 'Assessment', required: true, index: true },
    attemptId: { type: Types.ObjectId, ref: 'Attempt', required: true, index: true },
    studentId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    classroomId: { type: Types.ObjectId, ref: 'Classroom' },
    teacherId: { type: Types.ObjectId, ref: 'User' },
    type: { type: String, enum: EVENT_TYPES, required: true },
    message: String,
    severity: { type: String, enum: ['INFO', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'INFO' },
    isFlag: { type: Boolean, default: false },
    at: { type: Date, default: () => new Date() },
    endedAt: Date,
    durationSec: Number,
    occurrence: Number,
    confidence: Number,
    qIndex: Number,
    meta: Schema.Types.Mixed,
    autoAction: String,
    reviewStatus: { type: String, enum: REVIEW_STATUS },
    remarks: String,
    reviewedBy: { type: Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
  },
  { timestamps: true },
);
ProctorEventSchema.index({ assessmentId: 1, at: -1 });
ProctorEventSchema.index({ classroomId: 1, at: -1 });
export const ProctorEvent = model('ProctorEvent', ProctorEventSchema);

const ReportSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true },
    generatedBy: { type: Types.ObjectId, ref: 'User' },
    kind: String,
    format: String,
    params: Schema.Types.Mixed,
  },
  { timestamps: true },
);
export const Report = model('Report', ReportSchema);
