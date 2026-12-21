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

export interface StreamEvent {
  event: string;
  data: unknown;
}

export async function streamApi(
  path: string,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    Accept: "text/event-stream",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetchApi(`${API_BASE}${path}`, {
    method: "GET",
    headers,
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Stream failed with status ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);

      let event = "message";
      const dataLines: string[] = [];

      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) {
          event = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }

      if (dataLines.length > 0) {
        try {
          onEvent({ event, data: JSON.parse(dataLines.join("\n")) });
        } catch {
          // Ignore malformed frames.
        }
      }

      boundary = buffer.indexOf("\n\n");
    }
  }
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
