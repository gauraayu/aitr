import { Schema, model, Types } from 'mongoose';

export const ROLES = ['HEAD_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT'] as const;
export type Role = (typeof ROLES)[number];

const opts = { timestamps: true };

const InstitutionSchema = new Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    address: String,
    contactEmail: String,
    contactPhone: String,
    isDefault: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  opts,
);
export const Institution = model('Institution', InstitutionSchema);

const DepartmentSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true, index: true },
    name: { type: String, required: true },
    code: { type: String, required: true },
    branches: [String],
    active: { type: Boolean, default: true },
  },
  opts,
);
DepartmentSchema.index({ institutionId: 1, code: 1 }, { unique: true });
export const Department = model('Department', DepartmentSchema);

const SubjectSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true, index: true },
    departmentId: { type: Types.ObjectId, ref: 'Department' },
    name: { type: String, required: true },
    code: String,
  },
  opts,
);
export const Subject = model('Subject', SubjectSchema);

/** Enrollment numbers are normalised (trimmed, upper-case, no spaces) before the unique check. */
export const normEnrollment = (v: unknown) => (v == null || String(v).trim() === '' ? undefined : String(v).trim().toUpperCase().replace(/\s+/g, ''));

const UserSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true, index: true },
    departmentId: { type: Types.ObjectId, ref: 'Department' },
    role: { type: String, enum: ROLES, required: true, index: true },
    name: { type: String, required: true },
    email: { type: String, lowercase: true, trim: true },
    loginId: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    approved: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
    student: {
      rollNumber: String,
      enrollmentNumber: { type: String, set: normEnrollment },
      course: String,
      academicYear: String,
      branch: String,
      semester: Number,
      section: String,
    },
    designation: String,
    failedLogins: { type: Number, default: 0 },
    lockedUntil: Date,
    lastLoginAt: Date,
    currentSessionId: String,
    sessionsRevokedAt: Date,
    /** Set when an admin removes a disputed / incorrect registration. The record and its attempts are kept for investigation. */
    removedRegistration: { at: Date, by: { type: Types.ObjectId, ref: 'User' }, reason: String, enrollmentNumber: String },
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
  },
  opts,
);
UserSchema.index({ loginId: 1 }, { unique: true });
UserSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
UserSchema.index({ institutionId: 1, 'student.rollNumber': 1 });
UserSchema.index({ institutionId: 1, 'student.enrollmentNumber': 1 }, { unique: true, partialFilterExpression: { 'student.enrollmentNumber': { $type: 'string' } } });
export const User = model('User', UserSchema);

const ClassroomSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true, index: true },
    departmentId: { type: Types.ObjectId, ref: 'Department' },
    name: { type: String, required: true },
    course: String,
    branch: String,
    semester: Number,
    section: String,
    subject: { type: String, required: true },
    academicYear: String,
    academicSession: String,
    room: String,
    autoMap: { type: Boolean, default: true },
    teacherId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    capacity: { type: Number, default: 120 },
    archived: { type: Boolean, default: false },
  },
  opts,
);
export const Classroom = model('Classroom', ClassroomSchema);

const EnrollmentSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true },
    classroomId: { type: Types.ObjectId, ref: 'Classroom', required: true, index: true },
    studentId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  },
  opts,
);
EnrollmentSchema.index({ classroomId: 1, studentId: 1 }, { unique: true });
export const Enrollment = model('Enrollment', EnrollmentSchema);

const ClassSessionSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true },
    classroomId: { type: Types.ObjectId, ref: 'Classroom', required: true, index: true },
    teacherId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    subject: String,
    topic: String,
    startedAt: { type: Date, required: true },
    endedAt: Date,
    durationMin: Number,
    assessmentIds: [{ type: Types.ObjectId, ref: 'Assessment' }],
    participantCount: Number,
    remarks: String,
    corrections: [
      { at: Date, by: { type: Types.ObjectId, ref: 'User' }, field: String, from: Schema.Types.Mixed, to: Schema.Types.Mixed, reason: String },
    ],
  },
  opts,
);
ClassSessionSchema.index({ teacherId: 1, startedAt: -1 });
export const ClassSession = model('ClassSession', ClassSessionSchema);

const AuditLogSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', index: true },
    actorId: { type: Types.ObjectId, ref: 'User', index: true },
    actorRole: String,
    action: { type: String, required: true },
    targetType: String,
    targetId: String,
    reason: String,
    meta: Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
AuditLogSchema.index({ createdAt: -1 });
export const AuditLog = model('AuditLog', AuditLogSchema);

const NotificationSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    type: String,
    title: String,
    body: String,
    link: String,
    dedupeKey: String,
    read: { type: Boolean, default: false },
  },
  opts,
);
NotificationSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });
export const Notification = model('Notification', NotificationSchema);

/** Optional student master list uploaded by the institution, used to verify self-registrations. */
const StudentMasterSchema = new Schema(
  {
    institutionId: { type: Types.ObjectId, ref: 'Institution', required: true },
    enrollmentNumber: { type: String, required: true, trim: true, uppercase: true },
    rollNumber: { type: String, trim: true, uppercase: true },
    name: String,
    course: String,
    branch: String,
    academicYear: String,
    semester: Number,
    section: String,
  },
  opts,
);
StudentMasterSchema.index({ institutionId: 1, enrollmentNumber: 1 }, { unique: true });
export const StudentMaster = model('StudentMaster', StudentMasterSchema);

const SystemSettingSchema = new Schema({ key: { type: String, unique: true }, value: Schema.Types.Mixed }, opts);
export const SystemSetting = model('SystemSetting', SystemSettingSchema);
