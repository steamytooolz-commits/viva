// Browser-side fetch helpers.

async function handle<T>(res: Response): Promise<T> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON error page
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error;
    throw new Error(msg || `The request failed (HTTP ${res.status}).`);
  }
  return data as T;
}

export async function apiPost<T = Record<string, unknown>>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  return handle<T>(res);
}

export async function apiPut<T = Record<string, unknown>>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  return handle<T>(res);
}

export async function apiPatch<T = Record<string, unknown>>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  return handle<T>(res);
}

export async function apiDelete<T = Record<string, unknown>>(url: string): Promise<T> {
  const res = await fetch(url, { method: 'DELETE' });
  return handle<T>(res);
}

export async function apiGet<T = Record<string, unknown>>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  return handle<T>(res);
}

export function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}
