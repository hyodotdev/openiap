export interface HttpResult {
  status: number;
  headers?: Record<string, string>;
  body?: string;
}

export function json(status: number, value: unknown): HttpResult {
  return {
    status,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(value),
  };
}

export function html(status: number, body: string): HttpResult {
  return {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
    body,
  };
}

export function redirect(location: string): HttpResult {
  return { status: 303, headers: { location } };
}
