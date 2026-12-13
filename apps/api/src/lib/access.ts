import type { Request } from 'express';
import { Classroom, Assessment, Attempt, Enrollment } from '../models/index.js';
import { notFound, forbidden, oid } from './http.js';
import { isAdmin, sameInstitution } from './auth.js';

/** Teachers may only touch their own classrooms; admins any classroom in their institution. */
export async function loadClassroom(req: Request, id: unknown) {
  const c: any = await Classroom.findById(oid(id, 'classroom id'));
  if (!c || !sameInstitution(req.user!, c.institutionId)) throw notFound('Classroom');
  if (!isAdmin(req.user) && String(c.teacherId) !== req.user!.id) throw notFound('Classroom');
  return c;
}

export async function loadAssessmentForStaff(req: Request, id: unknown, lean = false) {
  const q = Assessment.findById(oid(id, 'assessment id'));
  const a: any = lean ? await q.lean() : await q;
  if (!a || !sameInstitution(req.user!, a.institutionId)) throw notFound('Assessment');
  if (!isAdmin(req.user) && String(a.teacherId) !== req.user!.id) throw notFound('Assessment');
  return a;
}

export async function loadAttemptForStaff(req: Request, id: unknown) {
  const at: any = await Attempt.findById(oid(id, 'attempt id'));
  if (!at) throw notFound('Attempt');
  const as = await loadAssessmentForStaff(req, at.assessmentId, true);
  return { attempt: at, assessment: as };
}

export async function loadOwnAttempt(req: Request, id: unknown, withSecret = false) {
  const q = Attempt.findById(oid(id, 'attempt id'));
  if (withSecret) q.select('+variantAnswers');
  const at: any = await q;
  if (!at || String(at.studentId) !== req.user!.id) throw notFound('Attempt');
  return at;
}

export async function teacherCanSeeStudent(req: Request, studentId: unknown) {
  if (isAdmin(req.user)) return true;
  const classes = await Classroom.find({ teacherId: req.user!.id }).select('_id').lean();
  const ok = await Enrollment.exists({ studentId, classroomId: { $in: classes.map((c) => c._id) } });
  if (!ok) throw forbidden();
  return true;
}
