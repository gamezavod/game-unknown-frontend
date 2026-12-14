import { gameAuthorization, showAccountMessage } from "./game-account";

export class GameApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retryable: boolean,
    readonly currentWorld?: unknown,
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
  const url = new URL(import.meta.env.BASE_URL + path.slice(1), location.origin);
  if (floodDemo) url.searchParams.set("player_id", demoPlayer());
  const authorization = gameAuthorization();
  let response: Response;
  try {
    response = await fetch(url, {
      method: body ? "POST" : "GET",
      mode: "same-origin",
      redirect: "error",
      credentials: floodDemo || authorization ? "omit" : "same-origin",
      headers: {
        ...(authorization && { Authorization: authorization }),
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
    if (response.status === 401 || response.status === 403 || error?.code === "auth_unavailable") {
      showAccountMessage(response.status);
    }
    const code = typeof error?.code === "string" ? error.code
      : response.status === 409 && Number.isFinite(error?.current?.serverSavedAt) ? "stale_world" : "api_error";
    throw new GameApiError(response.status, code, response.status >= 500 || response.status === 408 || response.status === 429,
      code === "stale_world" ? error?.current : undefined);
  }
  try {
    return await response.json() as T;
  } catch {
    throw new GameApiError(response.status, "connection", true);
  }
}

export async function openWorld<T>() {
  const body = floodDemo
    ? { initialSave: (await import("./flood-demo")).floodDemoSave() }
    : {};
  return gameRequest<T>("/game/session", body);
}
