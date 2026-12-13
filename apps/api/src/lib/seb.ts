import crypto from 'node:crypto';
import type { Request } from 'express';

/**
 * Safe Exam Browser verification (official mechanism):
 *   X-SafeExamBrowser-ConfigKeyHash = SHA256(absoluteRequestURL + ConfigKey)
 *   X-SafeExamBrowser-RequestHash   = SHA256(absoluteRequestURL + BrowserExamKey)
 * For fetch/XHR, the page can also pass the values from SEB's JavaScript API
 * (SafeExamBrowser.security.configKey / browserExamKey, computed for the page URL).
 * User-agent is never trusted on its own.
 */
export function verifySeb(req: Request, security: any): { ok: boolean; reason?: string } {
  if (!security?.requireSEB) return { ok: true };
  const cfgKeys: string[] = security.sebConfigKeys ?? [];
  const bekKeys: string[] = security.sebBrowserExamKeys ?? [];
  if (!cfgKeys.length && !bekKeys.length) return { ok: false, reason: 'SEB is required but the teacher has not configured SEB keys for this examination' };
  const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
  const check = (url: string, cfgHash?: string, bekHash?: string) =>
    (!!cfgHash && cfgKeys.some((k) => sha(url + k) === cfgHash.toLowerCase())) || (!!bekHash && bekKeys.some((k) => sha(url + k) === bekHash.toLowerCase()));

  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] ?? req.protocol;
  const host = (req.headers['x-forwarded-host'] as string) ?? req.get('host');
  const url = `${proto}://${host}${req.originalUrl}`;
  if (check(url, req.get('x-safeexambrowser-configkeyhash'), req.get('x-safeexambrowser-requesthash'))) return { ok: true };

  const js = (req.body?.seb ?? (req.query.sebUrl ? { url: req.query.sebUrl, configKey: req.query.sebConfigKey, browserExamKey: req.query.sebBek } : null)) as any;
  if (js?.url && check(String(js.url), js.configKey, js.browserExamKey)) return { ok: true };
  return { ok: false, reason: 'This examination must be opened in Safe Exam Browser using the configuration provided by your teacher' };
}
