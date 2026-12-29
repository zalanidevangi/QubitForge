export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/** Wraps a route handler so thrown ApiErrors become JSON responses. */
export async function safeRoute(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    const message = error instanceof Error ? error.message : "Unexpected server error";
    console.error("[qubitforge]", error);
    return json({ error: message }, 500);
  }
}

export function asString(value: unknown, field: string, opts: { min?: number; max?: number; fallback?: string } = {}): string {
  const fallback = opts.fallback;
  if (value === undefined || value === null || value === "") {
    if (fallback !== undefined) return fallback;
    throw new ApiError(400, `${field} is required`);
  }
  const str = String(value).trim();
  const min = opts.min ?? 1;
  const max = opts.max ?? 500;
  if (str.length < min) throw new ApiError(400, `${field} must be at least ${min} characters`);
  if (str.length > max) throw new ApiError(400, `${field} must be under ${max} characters`);
  return str;
}

export function asOptionalString(value: unknown, max = 2000): string {
  if (value === undefined || value === null) return "";
  const str = String(value).trim();
  return str.slice(0, max);
}

export function asNumber(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; fallback?: number } = {},
): number {
  if (value === undefined || value === null || value === "") {
    if (opts.fallback !== undefined) return opts.fallback;
    throw new ApiError(400, `${field} is required`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new ApiError(400, `${field} must be a finite number`);
  if (opts.min !== undefined && parsed < opts.min) throw new ApiError(400, `${field} must be at least ${opts.min}`);
  if (opts.max !== undefined && parsed > opts.max) throw new ApiError(400, `${field} must be at most ${opts.max}`);
  return parsed;
}

export function asOptionalNumber(
  value: unknown,
  fallback: number,
  opts: { min?: number; max?: number } = {},
): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const min = opts.min ?? -Infinity;
  const max = opts.max ?? Infinity;
  return Math.min(Math.max(parsed, min), max);
}

export function asBoolean(value: unknown, fallback = false): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  const str = String(value).toLowerCase();
  if (["true", "1", "yes", "on"].includes(str)) return true;
  if (["false", "0", "no", "off"].includes(str)) return false;
  return fallback;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function assertEmail(value: unknown): string {
  const email = String(value ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 200) throw new ApiError(400, "Enter a valid email address");
  return email;
}

export function assertPassword(value: unknown): string {
  const password = String(value ?? "");
  if (password.length < 8) throw new ApiError(400, "Password must be at least 8 characters");
  if (password.length > 200) throw new ApiError(400, "Password is too long");
  return password;
}
