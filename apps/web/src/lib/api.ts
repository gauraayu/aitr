export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public details?: unknown) {
    super(message);
  }
}

async function request<T = any>(method: string, url: string, body?: unknown, opts: { raw?: boolean } = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(url.startsWith('/api') ? url : `/api${url}`, {
    method,
    credentials: 'include',
    headers: { 'x-requested-with': 'aitr-portal', ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
  });
  if (opts.raw) {
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new ApiError(res.status, j?.error?.message ?? res.statusText, j?.error?.code);
    }
    return res as any;
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.ok === false) {
    if (res.status === 401 && typeof window !== 'undefined' && !url.includes('/auth/')) {
      const next = encodeURIComponent(location.pathname + location.search);
      if (!location.pathname.startsWith('/login')) location.href = `/login?next=${next}`;
    }
    throw new ApiError(res.status, j?.error?.message ?? `Request failed (${res.status})`, j?.error?.code, j?.error?.details);
  }
  return j.data as T;
}

export const api = {
  get: <T = any>(u: string) => request<T>('GET', u),
  post: <T = any>(u: string, b?: unknown) => request<T>('POST', u, b ?? {}),
  put: <T = any>(u: string, b?: unknown) => request<T>('PUT', u, b),
  patch: <T = any>(u: string, b?: unknown) => request<T>('PATCH', u, b),
  del: <T = any>(u: string) => request<T>('DELETE', u),
  upload: <T = any>(u: string, f: FormData) => request<T>('POST', u, f),
};

/** Downloads a file from the API (PDF/Excel/CSV) using the session cookie. */
export async function download(url: string, fallbackName = 'download') {
  const res: Response = await request('GET', url, undefined, { raw: true });
  const cd = res.headers.get('content-disposition') ?? '';
  const name = cd.match(/filename="?([^"]+)"?/)?.[1] ?? fallbackName;
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const qs = (o: Record<string, unknown>) =>
  '?' + Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
