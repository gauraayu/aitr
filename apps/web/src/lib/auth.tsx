'use client';
import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { api } from './api';
import { resetSocket } from './socket';

export interface Me {
  id: string;
  name: string;
  email?: string;
  loginId: string;
  role: 'HEAD_ADMIN' | 'ADMIN' | 'TEACHER' | 'STUDENT';
  mustChangePassword: boolean;
  institution?: { name: string; code: string };
  department?: { name: string; code: string };
  student?: { rollNumber?: string; enrollmentNumber?: string; course?: string; academicYear?: string; branch?: string; semester?: number; section?: string };
  designation?: string;
  isDemo?: boolean;
}

const Ctx = createContext<{ me: Me | null; loading: boolean; refresh: () => Promise<void>; logout: () => Promise<void> }>({ me: null, loading: true, refresh: async () => {}, logout: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      setMe(await api.get<Me | null>('/auth/me'));
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  const logout = async () => {
    await api.post('/auth/logout').catch(() => null);
    resetSocket();
    setMe(null);
    location.href = '/login';
  };
  return <Ctx.Provider value={{ me, loading, refresh, logout }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);

export const homeFor = (role?: string) => (role === 'STUDENT' ? '/student' : role === 'TEACHER' ? '/teacher' : role ? '/admin' : '/login');

/** Client-side guard (the API enforces permissions independently). */
export function useRequireRole(roles: Me['role'][]) {
  const { me, loading } = useAuth();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (loading) return;
    if (!me) router.replace(`/login?next=${encodeURIComponent(path + (typeof window !== 'undefined' ? window.location.search : ''))}`); // keeps ?code= for exam-code joining
    else if (me.mustChangePassword && !path.startsWith('/change-password')) router.replace('/change-password');
    else if (!roles.includes(me.role)) router.replace(homeFor(me.role));
  }, [me, loading, path, roles, router]);
  return { me, ready: !loading && !!me && roles.includes(me.role) && !me.mustChangePassword };
}
