import { Classroom, Enrollment, StudentMaster, User } from '../models/index.js';

/**
 * Saved academic groups: students are mapped automatically from their registered details
 * (branch + semester + section, plus course / academic year when both sides have them).
 */
const norm = (v: unknown) => (v == null ? '' : String(v).trim().toUpperCase());
const matches = (g: any, s: any) => {
  if (!g.branch || !g.semester || !g.section) return false; // a group needs these to auto-map
  if (norm(g.branch) !== norm(s.branch) || Number(g.semester) !== Number(s.semester) || norm(g.section) !== norm(s.section)) return false;
  if (g.course && s.course && norm(g.course) !== norm(s.course)) return false;
  if (g.academicYear && s.academicYear && norm(g.academicYear) !== norm(s.academicYear)) return false;
  return true;
};

/** Add one approved student to every matching group. Returns how many groups were joined. */
export async function autoMapStudent(user: any) {
  if (!user || user.role !== 'STUDENT' || !user.approved || !user.active || !user.student) return 0;
  const groups = await Classroom.find({ institutionId: user.institutionId, archived: false, autoMap: { $ne: false }, branch: { $exists: true }, semester: Number(user.student.semester) || -1 }).lean();
  let added = 0;
  for (const g of groups.filter((g) => matches(g, user.student))) {
    const r = await Enrollment.updateOne({ classroomId: g._id, studentId: user._id }, { $setOnInsert: { institutionId: g.institutionId } }, { upsert: true });
    added += r.upsertedCount;
  }
  return added;
}

/** Add every matching approved student to one group (on group creation / edit). */
export async function autoMapGroup(group: any) {
  if (!group || group.autoMap === false || group.archived || !group.branch || !group.semester || !group.section) return 0;
  const students = await User.find({ institutionId: group.institutionId, role: 'STUDENT', active: true, approved: true, 'student.semester': Number(group.semester) }).select('student').lean();
  let added = 0;
  for (const s of students.filter((s: any) => matches(group, s.student ?? {}))) {
    const r = await Enrollment.updateOne({ classroomId: group._id, studentId: s._id }, { $setOnInsert: { institutionId: group.institutionId } }, { upsert: true });
    added += r.upsertedCount;
  }
  return added;
}

/**
 * Verify a self-registration against the institution's student master list.
 * - No master list uploaded → `pending` (teacher/admin approves).
 * - Enrollment number found and details agree → `verified` (approved straight away).
 * - Not found or details differ → `pending` with the reason.
 */
export async function verifyAgainstMaster(institutionId: unknown, s: { enrollmentNumber: string; rollNumber?: string; branch?: string; semester?: number; section?: string }) {
  const hasList = await StudentMaster.exists({ institutionId });
  if (!hasList) return { verified: false, reason: 'Waiting for teacher or admin approval' };
  const m: any = await StudentMaster.findOne({ institutionId, enrollmentNumber: norm(s.enrollmentNumber) }).lean();
  if (!m) return { verified: false, reason: 'Enrollment number not found in the institution list — waiting for approval' };
  const diff = [
    m.rollNumber && s.rollNumber && norm(m.rollNumber) !== norm(s.rollNumber) && 'roll number',
    m.branch && s.branch && norm(m.branch) !== norm(s.branch) && 'branch',
    m.semester && s.semester && Number(m.semester) !== Number(s.semester) && 'semester',
    m.section && s.section && norm(m.section) !== norm(s.section) && 'section',
  ].filter(Boolean);
  if (diff.length) return { verified: false, reason: `Details do not match the institution list (${diff.join(', ')}) — waiting for approval` };
  return { verified: true, reason: 'Verified against the institution student list' };
}
