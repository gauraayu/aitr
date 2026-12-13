import { Schema, model, Types } from 'mongoose';

// No MCQ types by design.
export const QUESTION_TYPES = [
  'INTEGER',
  'NUMERICAL',
  'DECIMAL',
  'FILL_BLANK',
  'MULTI_BLANK',
  'CODING',
  'OUTPUT_PREDICTION',
  'DEBUGGING',
  'CODE_COMPLETION',
  'SQL',
  'FORMULA',
  'SHORT_ANSWER',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const CODE_TYPES: QuestionType[] = ['CODING', 'DEBUGGING', 'CODE_COMPLETION'];
export const LANGUAGES = ['python', 'c', 'cpp', 'java', 'javascript'] as const;

export const VariableSchema = new Schema(
  {
    name: { type: String, required: true },
    mode: { type: String, enum: ['fixed', 'list', 'range'], default: 'range' },
    value: Number,
    values: [Number],
    min: Number,
    max: Number,
    step: { type: Number, default: 1 },
    decimals: { type: Number, default: 0 },
  },
  { _id: false },
);

export const QuestionContent = {
  type: { type: String, enum: QUESTION_TYPES, required: true },
  title: { type: String, required: true },
  body: { type: String, default: '' },
  imageUrl: String,
  subject: String,
  unit: String,
  topic: String,
  difficulty: { type: String, enum: ['EASY', 'MEDIUM', 'HARD'], default: 'MEDIUM' },
  marks: { type: Number, default: 1, min: 0 },
  estimatedSeconds: Number,
  answer: {
    value: String,
    alternatives: [String],
    caseSensitive: { type: Boolean, default: false },
    tolerance: { type: Number, default: 0 },
    precision: Number,
    blanks: [{ _id: false, accepted: [String], caseSensitive: Boolean, marks: Number }],
    modelAnswer: String,
    rubric: String,
    explanation: String,
    partialMarks: { type: Boolean, default: true },
    sqlSetup: String,
    referenceQuery: String,
  },
  dynamic: {
    enabled: { type: Boolean, default: false },
    variables: [VariableSchema],
    formula: String,
    sameForAll: { type: Boolean, default: false },
  },
  coding: {
    languages: [{ type: String }],
    starterCode: { type: Map, of: String },
    inputFormat: String,
    outputFormat: String,
    constraints: String,
    timeLimitMs: { type: Number, default: 2000 },
    memoryMb: { type: Number, default: 128 },
    testCases: [{ _id: false, input: String, expectedOutput: String, hidden: Boolean, marks: Number }],
    /** Teacher's model answer (never sent to students; used to verify test cases). */
    referenceSolution: { language: String, source: String },
  },
};

const QuestionSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true, index: true },
    ownerId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    bank: { type: String, default: 'My Questions' },
    sharedWith: [{ type: Types.ObjectId, ref: 'User' }],
    source: { type: String, enum: ['BANK', 'ON_THE_SPOT', 'IMPORT'], default: 'BANK' },
    savedToBank: { type: Boolean, default: true },
    archived: { type: Boolean, default: false },
    version: { type: Number, default: 1 },
    timesUsed: { type: Number, default: 0 },
    ...QuestionContent,
  },
  { timestamps: true },
);
QuestionSchema.index({ title: 'text', body: 'text', topic: 'text' });
QuestionSchema.index({ ownerId: 1, savedToBank: 1, archived: 1, updatedAt: -1 });
export const Question = model('Question', QuestionSchema);

const QuestionVersionSchema = new Schema(
  {
    questionId: { type: Types.ObjectId, ref: 'Question', required: true, index: true },
    version: { type: Number, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    editedBy: { type: Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
QuestionVersionSchema.index({ questionId: 1, version: 1 }, { unique: true });
export const QuestionVersion = model('QuestionVersion', QuestionVersionSchema);
