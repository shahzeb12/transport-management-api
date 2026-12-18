const API_BASE = "http://localhost:3000/api/v1";

interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  idempotencyKey?: string;
}

interface ApiResponse<T = unknown> {
  status: number;
  data: T;
  headers: Headers;
}

function getAccessToken(): string | null {
  return localStorage.getItem("accessToken");
}

function getRefreshToken(): string | null {
  return localStorage.getItem("refreshToken");
}

function setTokens(access: string, refresh: string): void {
  localStorage.setItem("accessToken", access);
  localStorage.setItem("refreshToken", refresh);
}

function clearTokens(): void {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
}

function isLoggedIn(): boolean {
  return getAccessToken() !== null;
}

async function tryRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) return false;

    const body = await res.json();
    const { accessToken, refreshToken: newRefresh } = body.data;
    setTokens(accessToken, newRefresh);
    return true;
  } catch {
    return false;
  }
}

async function fetchApi(
  url: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error(
      `Cannot reach API at ${API_BASE}. Is the backend running? (bun run start)`,
    );
  }
}

async function request<T = unknown>(
  path: string,
  options: ApiOptions = {},
): Promise<ApiResponse<T>> {
  const { method = "GET", body, headers = {}, idempotencyKey } = options;

  const reqHeaders: Record<string, string> = {
    ...headers,
  };

  if (body !== undefined) {
    reqHeaders["Content-Type"] = "application/json";
  }

  const token = getAccessToken();
  if (token) {
    reqHeaders["Authorization"] = `Bearer ${token}`;
  }

  if (idempotencyKey) {
    reqHeaders["Idempotency-Key"] = idempotencyKey;
  }

  let res = await fetchApi(`${API_BASE}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // On 401, attempt one refresh and retry
  if (res.status === 401 && token) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      const newToken = getAccessToken();
      if (newToken) {
        reqHeaders["Authorization"] = `Bearer ${newToken}`;
        res = await fetchApi(`${API_BASE}${path}`, {
          method,
          headers: reqHeaders,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      }
    } else {
      clearTokens();
      window.location.hash = "/login";
      window.location.reload();
    }
  }

  let data: T;
  try {
    data = await res.json();
  } catch {
    data = null as T;
  }

  return {
    status: res.status,
    data,
    headers: res.headers,
  };
}

export const api = {
  get: <T = unknown>(path: string, options?: Omit<ApiOptions, "method" | "body">) =>
    request<T>(path, { ...options, method: "GET" }),

  post: <T = unknown>(path: string, body?: unknown, options?: Omit<ApiOptions, "method" | "body">) =>
    request<T>(path, { ...options, method: "POST", body }),

  patch: <T = unknown>(path: string, body?: unknown, options?: Omit<ApiOptions, "method" | "body">) =>
    request<T>(path, { ...options, method: "PATCH", body }),

  delete: <T = unknown>(path: string, options?: Omit<ApiOptions, "method" | "body">) =>
    request<T>(path, { ...options, method: "DELETE" }),
};

export function formatApiError(payload: unknown): string {
  const data = payload as
    | { message?: string; errors?: { field: string; message: string }[] }
    | null;

  const message = data?.message ?? "Request failed";
  const details = Array.isArray(data?.errors)
    ? data!.errors.map((e) => `${e.field || "body"}: ${e.message}`).join("; ")
    : "";

  return details ? `${message} (${details})` : message;
}

export { setTokens, clearTokens, isLoggedIn, getAccessToken, getRefreshToken };
