import { forestAction, type ForestAction } from "./world-api";
import type { Cell } from "./map-data";

export function showForestDialog(
  cell: Cell,
  save: (action: ForestAction) => Promise<boolean>,
  close: () => void,
) {
  const action = forestAction(cell);
  const plant = action === "plantForest";
  const dialog = document.createElement("dialog");
  dialog.id = "forest-dialog";
  dialog.className = "settle-dialog settle-sheet";
  dialog.setAttribute("aria-labelledby", "forest-title");
  dialog.setAttribute("aria-describedby", "forest-description");
  const title = cell.sapling ? "Саженец растёт" : plant ? "Свободный луг" : "Лес";
  const description = cell.sapling
    ? "Деревья вырастут сами, даже если ты выйдешь из игры. Пока саженец растёт, строить здесь нельзя."
    : plant
      ? "Лес помогает очищать воздух. Рядом с лесом у лесопилки на два хода больше. Для строительства придётся освободить участок."
      : "Здесь останется луг для строительства. Без леса воздух очищается медленнее, а соседняя лесопилка может потерять два хода.";
  dialog.innerHTML = `<div class="settle-sheet-handle"></div>
    <h2 id="forest-title">${title}</h2><p id="forest-description" role="status">${description}</p>
    ${action ? `<button type="button" class="settle-action settle-action--${plant ? "primary" : "danger"}" data-forest="${action}">${plant ? "Посадить лес" : "Вырубить лес"}</button>` : ""}
    <button type="button" class="settle-action" data-cancel autofocus>${action ? "Отмена" : "Понятно"}</button>`;
  const cancel = dialog.querySelector<HTMLButtonElement>("[data-cancel]")!;
  const confirm = dialog.querySelector<HTMLButtonElement>("[data-forest]");
  const status = dialog.querySelector("p")!;
  cancel.onclick = () => dialog.close();
  dialog.oncancel = event => { if (cancel.disabled) event.preventDefault(); };
  dialog.onclose = () => { dialog.remove(); close(); };
  if (confirm && action) confirm.onclick = async () => {
    if (confirm.disabled) return;
    confirm.disabled = cancel.disabled = true;
    status.textContent = "Сохраняем изменения…";
    try {
      if (await save(action)) return dialog.close();
      status.textContent = "Участок изменился. Выбери его на карте ещё раз.";
    } catch {
      status.textContent = "Не удалось подтвердить сохранение. Проверь соединение и выбери участок ещё раз.";
    }
    confirm.hidden = true;
    cancel.disabled = false;
    cancel.textContent = "К карте";
    cancel.focus();
  };
  document.body.append(dialog);
  dialog.showModal();
  return (current?: Cell) => {
    if (!dialog.open || cancel.disabled) return;
    if (cell.sapling && current?.type === "forest" && !current.flooded) {
      dialog.querySelector("h2")!.textContent = "Лес вырос";
      status.textContent = "Деревья уже очищают воздух. Если рядом есть лесопилка, она получит два дополнительных хода за смену.";
    } else if (!current || forestAction(current) !== action || !!current.sapling !== !!cell.sapling) {
      dialog.close();
    }
  };
}
