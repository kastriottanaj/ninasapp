// Same-origin client for the Django API (proxied by next.config.ts rewrites).

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: { code?: string; [key: string]: unknown },
  ) {
    super(`API ${status} ${body?.code ?? ''}`.trim());
  }
}

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

async function csrfToken(): Promise<string> {
  const existing = readCookie('ninas_csrftoken');
  if (existing) return existing;
  const response = await fetch('/api/v1/staff/csrf', { credentials: 'same-origin', cache: 'no-store' });
  return (await response.json()).csrf_token as string;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const method = init.method ?? 'GET';
  const headers: Record<string, string> = { accept: 'application/json' };
  if (method !== 'GET') {
    headers['content-type'] = 'application/json';
    headers['x-csrftoken'] = await csrfToken();
  }
  const response = await fetch(`/api/v1/${path}`, {
    method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: 'same-origin',
    cache: 'no-store',
    signal: init.signal,
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 403 && (body.code === 'not_authenticated' || body.code === 'permission_denied')) {
      // Session ended (signed out elsewhere, expired or revoked): a full reload to sign-in drops
      // every piece of staff data held in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    }
    throw new ApiError(response.status, body);
  }
  return body as T;
}

/** Multipart upload (a dish photo). The browser sets the multipart boundary itself. */
export async function apiForm<T>(path: string, form: FormData, method = 'PUT'): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, {
    method,
    headers: { accept: 'application/json', 'x-csrftoken': await csrfToken() },
    body: form,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, body);
  return body as T;
}
