// Сайт и игра используют одно хранилище только на этом HTTPS-источнике.
const site = "https://gamezavod.com";
const tokenKey = "auth_token";
const onSite = typeof location !== "undefined" && location.origin === site;

function siteToken(): string | null {
  if (!onSite) return null;
  try {
    return localStorage.getItem(tokenKey) || null;
  } catch {
    return null;
  }
}

// Фиксируем одну личность на всё время жизни вкладки. Старая команда
// никогда не должна отправиться с токеном следующего игрока.
const initialToken = siteToken();
let blocked = false;

export function showAccountMessage(status: number) {
  if (blocked) return;
  blocked = true;
  const dialog = document.querySelector<HTMLDialogElement>("#game-account")!;
  const title = dialog.querySelector("h1")!;
  const message = dialog.querySelector("p")!;
  if (status === 403) {
    title.textContent = "Нет доступа к острову";
    message.textContent = "Проверь, с каким аккаунтом ты вошёл в GameZavod.";
  } else if (status >= 500) {
    title.textContent = "Не удалось проверить вход";
    message.textContent = "Сервис GameZavod временно недоступен. Попробуй ещё раз чуть позже.";
  } else if (initialToken) {
    title.textContent = "Подтверди вход";
    message.textContent = "Открой GameZavod, войди в аккаунт и вернись к игре.";
  }
  dialog.addEventListener("cancel", event => event.preventDefault());
  dialog.querySelector("button")!.addEventListener("click", () => location.reload());
  dialog.showModal();
}

function accountChanged() {
  if (siteToken() === initialToken) return false;
  if (!blocked) document.body.inert = true;
  blocked = true;
  location.reload();
  return true;
}

export function watchAccount(): boolean {
  if (!onSite) return true;
  window.addEventListener("storage", event => {
    if (event.key === tokenKey || event.key === null) accountChanged();
  });
  window.addEventListener("pageshow", accountChanged);
  window.addEventListener("focus", accountChanged);
  if (accountChanged()) return false;
  if (!initialToken) showAccountMessage(401);
  return !blocked;
}

export function gameAuthorization(): string | undefined {
  if (blocked || accountChanged()) throw new Error("Игровая сессия завершена");
  return initialToken ? `Bearer ${initialToken}` : undefined;
}
