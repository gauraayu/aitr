import type { Server } from 'socket.io';

let io: Server | null = null;
export const setIO = (s: Server) => {
  io = s;
};
export const getIO = () => io;

export const rooms = {
  staff: (assessmentId: string) => `exam:${assessmentId}:staff`,
  students: (assessmentId: string) => `exam:${assessmentId}:students`,
  attempt: (attemptId: string) => `attempt:${attemptId}`,
  user: (userId: string) => `user:${userId}`,
};

export function emitStaff(assessmentId: unknown, event: string, payload: unknown) {
  io?.to(rooms.staff(String(assessmentId))).emit(event, payload);
}
export function emitAttempt(attemptId: unknown, event: string, payload: unknown) {
  io?.to(rooms.attempt(String(attemptId))).emit(event, payload);
}
export function emitStudents(assessmentId: unknown, event: string, payload: unknown) {
  io?.to(rooms.students(String(assessmentId))).emit(event, payload);
}
export function emitUser(userId: unknown, event: string, payload: unknown) {
  io?.to(rooms.user(String(userId))).emit(event, payload);
}
