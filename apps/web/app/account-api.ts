let refreshInFlight: Promise<boolean> | undefined;

function refreshSession() {
  refreshInFlight ??= (async () => {
    const rotate = async () => {
      // A different tab may have refreshed while this tab was waiting for the lock.
      const profile = await fetch("/api/auth/me", { cache: "no-store" });
      if (profile.ok) return true;
      const response = await fetch("/api/auth/refresh", { method: "POST" });
      return response.ok;
    };
    return navigator.locks
      ? navigator.locks.request("geointel-refresh", rotate)
      : rotate();
  })().finally(() => {
    refreshInFlight = undefined;
  });
  return refreshInFlight;
}

export async function apiResponse(
  path: string,
  options?: RequestInit,
  retry = true,
): Promise<Response> {
  const send = async () => {
    try {
      return await fetch(`/api${path}`, { ...options, cache: "no-store" });
    } catch (error) {
      if (options?.signal?.aborted || !(error instanceof TypeError))
        throw error;
      throw new ApiError(
        0,
        "Could not reach GeoIntel. Check that both apps are running, then try again.",
      );
    }
  };
  let response = await send();
  if (response.status === 401 && retry && (await refreshSession()))
    response = await send();
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      error.message ??
        (response.status >= 500
          ? "GeoIntel is unavailable. Check that the API and database are running."
          : "Request failed. Try again."),
    );
  }
  return response;
}

export async function api<T>(
  path: string,
  options?: RequestInit,
  retry = true,
): Promise<T> {
  const response = await apiResponse(path, options, retry);
  return response.status === 204 ? (undefined as T) : response.json();
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function post(body: object): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
