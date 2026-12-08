export class GameApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
  }
}

export function newGameId() {
  // getRandomValues работает и по HTTP в локальной сети.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}

export const floodDemo = import.meta.env.DEV && typeof location !== "undefined"
  && new URLSearchParams(location.search).has("flood-demo");
let demoPlayerId: string | undefined;

function demoPlayer() {
  if (demoPlayerId) return demoPlayerId;
  demoPlayerId = newGameId();
  try {
    const key = "game:flood-demo";
    const saved = sessionStorage.getItem(key);
    if (saved && /^[a-f0-9]{32}$/.test(saved)) demoPlayerId = saved;
    else sessionStorage.setItem(key, demoPlayerId);
  } catch {
    // Если хранилище недоступно, демосессия живёт до обновления.
  }
  return demoPlayerId;
}

export async function gameRequest<T>(path: string, body?: object, key?: string): Promise<T> {
  const url = floodDemo ? new URL(path, location.origin) : undefined;
  url?.searchParams.set("player_id", demoPlayer());
  let response: Response;
  try {
    response = await fetch(url ?? path, {
      method: body ? "POST" : "GET",
      credentials: url ? "omit" : "same-origin",
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        ...(key && { "Idempotency-Key": key }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new GameApiError(0, "connection", true);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const code = typeof error?.code === "string" ? error.code
      : response.status === 409 && Number.isFinite(error?.current?.serverSavedAt) ? "stale_world" : "api_error";
    throw new GameApiError(response.status, code, response.status >= 500 || response.status === 408 || response.status === 429);
  }
  try {
    return await response.json() as T;
  } catch {
    throw new GameApiError(response.status, "connection", true);
  }
}

let openingSession: Promise<unknown> | undefined;

async function openGuestWorld() {
  const body = floodDemo
    ? { initialSave: (await import("./flood-demo")).floodDemoSave() }
    : {};
  return gameRequest<unknown>("/game/session", body);
}

/** Карта и смены могут открыться одновременно: cookie гостя назначается одним запросом. */
export async function withGuestWorld<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (!(error instanceof GameApiError) || error.status !== 404) throw error;
    openingSession ??= openGuestWorld().finally(() => {
      openingSession = undefined;
    });
    await openingSession;
    return load();
  }
}
