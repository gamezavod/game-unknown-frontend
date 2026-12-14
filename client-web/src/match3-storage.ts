// Смена хранится отдельно для каждого игрока. Старую копию из вкладки
// переносим при первом успешном сохранении, в том числе после обновления игры.
export function readShift(key: string): string | null {
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null) return saved;
  } catch {
    // Браузер может запрещать постоянное хранение.
  }
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeShift(key: string, value?: string) {
  let stored = false;
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    stored = true;
  } catch {
    // Оставляем возможность перезагрузить вкладку при ограничениях браузера.
  }
  try {
    if (stored || value === undefined) sessionStorage.removeItem(key);
    else {
      sessionStorage.setItem(key, value);
      // При исчерпании квоты старая копия не должна перекрыть новый ход.
      localStorage.removeItem(key);
    }
  } catch {
    // При отключении обоих хранилищ остаётся состояние в памяти и серверная пауза.
  }
}
