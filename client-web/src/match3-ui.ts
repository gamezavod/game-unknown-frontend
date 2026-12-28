import { renderArt } from "./ui-art";
import { escapeText } from "./island-api";
import { syncBrowserTheme } from "./theme";
import { penpotVectors } from "./penpot-vectors";
import { match3Tile, renderMatch3Chip, match3TileStyle } from "./penpot-match3-tiles";
import { readShift, writeShift } from "./match3-storage";
import { movesLabel, shiftMovesDescription, workersLabel } from "./match3-copy";
import { clearWetCells, drainageMoves, drainedTitle, islandCellCount, startWetProgress, type WetProgress } from "./drainage";
import {
  amphoraAtDepth,
  areAdjacent,
  attemptMove,
  boardSize,
  createBoard,
  findMatches,
  findPossibleMoves,
  matchThreeThemes,
  planBonus,
  positionFromSwipe,
  resultReward,
  samePosition,
  strikeRow,
  swap,
  tripledPlanBonus,
  type Board,
  type CascadeResult,
  type CascadeStep,
  type ChipId,
  type MatchThreeTheme,
  type Position,
  type ShiftId,
} from "./match3";
import {
  match3Api,
  Match3ApiError,
  newMatch3RunId,
  type ClientResult,
  type DrainResult,
  type Goal,
  type Match3Answer,
  type Match3Question,
  type Match3Result,
  type Match3State,
  type ShiftView,
  type Warehouse,
} from "./match3-api";
import { match3Icons, type Match3IconName } from "./penpot-emoji";

type Screen = "hub" | "brief" | "game" | "result";
type Modal = "pause" | "rules" | "storageFull" | "noCharges" | "noEnergy" | "noWorkers" | "hint" | "drainIntro" | undefined;

interface Shift {
  board: Board;
  moves: number;
  collected: number;
  theme: MatchThreeTheme;
  /** Сколько рядов амфора уже прошла в текущих раскопках. */
  digDepth: number;
  digTarget: number;
  amphora: Position | null;
  /** Заряд молнии очищает выбранный ряд без траты хода. */
  lightningCharges: number;
  lightningEnabled: boolean;
  /** После нажатия молнии следующая выбранная фишка задает очищаемый ряд. */
  lightningArmed: boolean;
  wet?: WetProgress;
}

interface LocalRun extends ClientResult {
  board: Board;
  goal: Goal;
  movesTotal: number;
  lightningEnabled: boolean;
  pending?: boolean;
  paused?: boolean;
  pendingPause?: boolean;
}

interface ResultState {
  runId: string;
  reward: Pick<Match3Result, "collected" | "bonus" | "credited" | "overflow"> & { reachedGoal: boolean };
  theme: MatchThreeTheme;
  digFound: boolean;
  questionOpen: boolean;
  quiz: ResultQuiz;
  drain?: DrainResult;
}

type ResultQuiz =
  | { status: "loading" | "unavailable" }
  | { status: "ready"; card: Match3Question; selectedAnswer?: number }
  | { status: "answering" | "retry"; card: Match3Question; selectedAnswer: number }
  | { status: "answered"; card: Match3Question; feedback: Match3Answer };

const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const resources = { sawmill: "wood", farm: "food", quarry: "stone", mine: "iron", dig: "food" } as const;
const resourceLabels = { wood: "дерево", food: "еда", stone: "камень", iron: "железо" } as const;
const previewWarehouse: Warehouse = {
  wood: { amount: 120, limit: 200 },
  food: { amount: 80, limit: 200 },
  stone: { amount: 60, limit: 200 },
  iron: { amount: 0, limit: 200 },
};

function art(name: Match3IconName, className = "") {
  return renderArt(match3Icons[name], className);
}

function controlIcon(name: "back" | "next") {
  return renderArt(penpotVectors[name], "m3-control-art");
}

function resourceArt(theme: MatchThreeTheme, className: string) {
  const source = theme.kind === "dig" ? matchThreeThemes.farm : theme;
  return source.id === "sawmill"
    ? art("woodStock", className)
    : renderMatch3Chip(source.id, source.mainChip, className);
}

function stockCard(theme: MatchThreeTheme, label: string, amount: number, limit: number) {
  const icon = resourceArt(theme, "m3-stock-art");
  const percent = limit > 0 ? Math.min(100, (amount / limit) * 100) : 0;
  return `<section class="m3-stock-card">${icon}<div class="m3-stock-details"><div><small>${label}</small><b>${amount} / ${limit}</b></div><i><em style="width:${percent}%"></em></i></div></section>`;
}

function shiftControl(name: "pause" | "hint" | "lightning") {
  return `<span class="m3-shift-control" style="--icon: url('${import.meta.env.BASE_URL}ui/penpot-match3/${name}.svg')" aria-hidden="true"></span>`;
}

function positionKey(position: Position) {
  return `${position.row}:${position.column}`;
}

export function mountMatchThree() {
  const root = $("#match3");
  const entry = $("#open-shifts");
  const preview = import.meta.env.DEV && new URLSearchParams(location.search).has("match3-preview");
  let screen: Screen = "hub";
  let modal: Modal;
  let selectedTheme: MatchThreeTheme = matchThreeThemes.sawmill;
  let selectedBuildingId: string | undefined;
  let shift: Shift | undefined;
  let selected: Position | undefined;
  let hint: Position[] = [];
  let presentationBoard: Board | undefined;
  let clearing: Position[] = [];
  let dropping: Position[] = [];
  let swapping: [Position, Position] | undefined;
  let boardPhase: "swap" | "return" | "clear" | "drop" | undefined;
  let busy = false;
  let initialLoad: Promise<void> | undefined;
  let warehouse = preview ? previewWarehouse : undefined;
  let serverSavedAt = 0;
  let serverShifts: Match3State["shifts"] = [];
  let activeRun: LocalRun | undefined;
  let storageKey: string | undefined;
  const seenDrainIntros = new Set<string>();
  let excavationSiteId: string | undefined;
  let issue: { message: string; retry?: () => Promise<void> } | undefined;
  /** Раскопки сохраняют прогресс, если в смене закончились ходы. */
  let savedDigDepth = 0;
  let floodedCount = 0;
  let requestedDrain = false;
  let result: ResultState | undefined;
  let swipeStart:
    | { position: Position; clientX: number; clientY: number; pointerId: number }
    | undefined;

  const nightClass = () => (document.body.classList.contains("night") ? " m3-screen--night" : "");

  const publishWarehouse = () => {
    window.dispatchEvent(new CustomEvent("match3:warehouse", { detail: warehouse }));
  };

  const close = () => {
    root.hidden = true;
    modal = undefined;
    issue = undefined;
    if (screen === "result") {
      rememberResult();
      result = undefined;
      screen = "hub";
    }
    document.body.classList.remove("match3-open");
    syncBrowserTheme();
  };
  const open = (dedicated = false, shiftId?: ShiftId, buildingId?: string) => {
    selectedBuildingId = buildingId;
    requestedDrain = dedicated;
    if (shiftId && (screen === "hub" || screen === "brief")) {
      selectedTheme = themeFor(shiftId, serverShifts.find((item) => item.shiftId === shiftId));
      screen = "brief";
    }
    root.hidden = false;
    document.body.classList.add("match3-open");
    modal = undefined;
    syncBrowserTheme();
    render();
    if (preview) return;
    if (initialLoad) {
      // Первый запрос уже загружает список. Для конкретной постройки нужны её правила.
      if (shiftId) void initialLoad.then(() => perform(() => loadState("brief")));
    } else {
      void perform(() => loadState(shiftId ? "brief" : "hub"));
    }
  };
  entry.addEventListener("click", () => open());
  $("#open-drain").addEventListener("click", () => open(true));

  function potPosition() {
    return shift?.amphora ?? undefined;
  }

  function stockFor(id: ShiftId) {
    return warehouse?.[resources[id]] ?? { amount: 0, limit: 0 };
  }

  function themeFor(id: ShiftId, rules?: Pick<ShiftView, "goal" | "moves">): MatchThreeTheme {
    const base = matchThreeThemes[id];
    return rules ? {
      ...base,
      mainChip: rules.goal.chipId ?? base.mainChip,
      goal: rules.goal.target,
      bonus: rules.goal.bonus,
      moves: rules.moves,
    } : base;
  }

  function updateBoard(grid: HTMLElement) {
    if (!shift) return;
    const board = presentationBoard ?? shift.board;
    const themeId = shift.theme.id;
    const hinted = new Set(hint.map(positionKey));
    const falling = new Set(dropping.map(positionKey));
    const cleared = new Set(clearing.map(positionKey));
    const wet = new Set(shift.wet?.remaining.map(positionKey));
    const pot = potPosition();
    board.forEach((row, rowIndex) => {
      row.forEach((renderedChip, column) => {
        const position = { row: rowIndex, column };
        const isPot = samePosition(pot, position);
        const { file, label } = match3Tile(themeId, isPot ? "pot" : renderedChip);
        const isWet = wet.has(positionKey(position));
        const swapTarget =
          swapping && samePosition(swapping[0], position)
            ? swapping[1]
            : swapping && samePosition(swapping[1], position)
              ? swapping[0]
              : undefined;
        const swapX = swapTarget
          ? swapTarget.column > column
            ? "calc(100% + var(--m3-tile-gap))"
            : swapTarget.column < column
              ? "calc(-100% - var(--m3-tile-gap))"
              : "0px"
          : "0px";
        const swapY = swapTarget
          ? swapTarget.row > rowIndex
            ? "calc(100% + var(--m3-tile-gap))"
            : swapTarget.row < rowIndex
              ? "calc(-100% - var(--m3-tile-gap))"
              : "0px"
          : "0px";
        const classes = [
          "m3-chip",
          isWet ? "is-wet" : "",
          isPot ? "m3-chip--pot" : "",
          samePosition(selected, position) ? "is-selected" : "",
          hinted.has(positionKey(position)) ? "is-hinted" : "",
          cleared.has(positionKey(position)) ? "is-clearing" : "",
          falling.has(positionKey(position)) ? "is-dropping" : "",
          boardPhase === "swap" && swapTarget ? "is-swapping" : "",
          boardPhase === "return" && swapTarget ? "is-returning" : "",
        ]
          .filter(Boolean)
          .join(" ");
        // Сохраняем узлы фишек между кадрами, чтобы браузер не рисовал поле заново.
        let cell = grid.children[rowIndex * boardSize + column] as HTMLButtonElement | undefined;
        if (!cell) {
          cell = document.createElement("button");
          cell.setAttribute("role", "gridcell");
          cell.dataset.cell = positionKey(position);
          const art = document.createElement("span");
          art.className = "m3-art m3-tile-art m3-chip-art";
          art.setAttribute("aria-hidden", "true");
          cell.append(art);
          grid.append(cell);
        }
        const art = cell.firstElementChild as HTMLElement;
        if (art.dataset.tile !== file) {
          art.dataset.tile = file;
          art.style.cssText = match3TileStyle(file);
        }
        if (cell.className !== classes) cell.className = classes;
        const name = label + (isWet ? ", мокрая ячейка" : "");
        if (cell.ariaLabel !== name) cell.ariaLabel = name;
        const pressed = String(samePosition(selected, position));
        if (cell.ariaPressed !== pressed) cell.ariaPressed = pressed;
        if (cell.disabled !== isPot) cell.disabled = isPot;
        if (swapTarget) {
          cell.style.setProperty("--swap-x", swapX);
          cell.style.setProperty("--swap-y", swapY);
        } else if (falling.has(positionKey(position))) {
          cell.style.cssText = "--drop-delay:" + rowIndex * 8 + "ms";
        } else if (cell.hasAttribute("style")) {
          cell.removeAttribute("style");
        }
      });
    });
  }

  function updateGameFrame() {
    if (!shift || screen !== "game" || !root.querySelector(".m3-game")) {
      render();
      return;
    }
    updateBoard(root.querySelector<HTMLElement>(".m3-board")!);
    const amount = root.querySelector<HTMLElement>("[data-match-amount]");
    const moves = root.querySelector<HTMLElement>("[data-match-moves]");
    const movesCaption = root.querySelector<HTMLElement>("[data-match-moves-label]");
    const progress = root.querySelector<HTMLElement>("[data-match-progress]");
    const { current, progress: fraction } = gameProgress(shift);
    if (amount) amount.textContent = `${current} / ${shift.theme.goal}`;
    if (moves) moves.textContent = String(shift.moves);
    if (movesCaption) movesCaption.textContent = movesLabel(shift.moves);
    if (progress) {
      progress.style.width = `${Math.min(100, fraction * 100)}%`;
    }
    const wetCount = root.querySelector<HTMLElement>("[data-wet-count]");
    if (wetCount && shift.wet) wetCount.textContent = `Осушение · ${shift.wet.cleared} / ${shift.wet.target}`;
    updateGameActions();
  }

  function gameProgress(current: Shift) {
    if (current.theme.kind === "dig") return { current: Number(current.digDepth >= current.digTarget), progress: current.digDepth / current.digTarget };
    const amount = current.wet?.dedicated ? current.wet.cleared : current.collected;
    return { current: amount, progress: amount / current.theme.goal };
  }

  function gameContext() {
    if (!shift) return "";
    if (shift.lightningArmed) return "Выбери ряд для молнии";
    if (shift.lightningCharges > 0) return "Энергии хватает · молния доступна";
    if (shift.theme.kind === "dig" || shift.wet?.dedicated) return shift.theme.contextText;
    return `Цель смены · ${shift.theme.goal} ${shift.theme.resourcePlural}`;
  }

  function lightningLabel() {
    if (shift?.theme.id !== "sawmill" || shift.wet?.dedicated) return "Без молнии";
    if (!shift?.lightningEnabled) return "Нет энергии";
    return `Молния · ${shift.lightningCharges}`;
  }

  function updateGameActions() {
    if (!shift) return;
    const banner = root.querySelector<HTMLElement>("[data-match-banner]");
    const lightning = root.querySelector<HTMLButtonElement>('[data-action="lightning"]');
    const label = lightning?.querySelector("[data-lightning-label]");
    if (banner) banner.textContent = gameContext();
    if (lightning) {
      lightning.classList.toggle("is-powered", shift.lightningCharges > 0);
      lightning.setAttribute("aria-pressed", String(shift.lightningArmed));
    }
    if (label) label.textContent = lightningLabel();
  }

  function changedPositions(before: Board, after: Board): Position[] {
    const changed: Position[] = [];
    for (let row = 0; row < before.length; row++)
      for (let column = 0; column < before[row].length; column++)
        if (before[row][column] !== after[row][column])
          changed.push({ row, column });
    return changed;
  }

  function overlay() {
    if (issue) {
      const retry = issue.retry
        ? '<button class="m3-primary" data-action="retry">Повторить</button><button class="m3-secondary" data-action="close">На остров</button>'
        : '<button class="m3-primary" data-action="close-issue">Понятно</button>';
      return `<div class="m3-modal-backdrop"><section class="m3-modal" role="alertdialog" aria-modal="true" aria-label="Рабочие смены"><p>${escapeText(issue.message)}</p>${retry}</section></div>`;
    }
    if (!modal) return "";
    if (modal === "drainIntro") {
      const wetCell = `<span class="m3-intro-wet-cell">${art("waterDrop")}</span>`;
      return `<div class="m3-modal-backdrop"><section class="m3-modal m3-modal--drain-intro" role="dialog" aria-modal="true" aria-labelledby="drain-intro-title" aria-describedby="drain-intro-rule">
        <h2 id="drain-intro-title">Как осушить остров</h2>
        <p id="drain-intro-rule">Если в ряд попадёт мокрая ячейка, вода с неё исчезнет.</p>
        <div class="m3-drain-formula">
          <div><span class="m3-drain-illustration" aria-hidden="true">${wetCell}${wetCell}</span><b>2 мокрые ячейки</b><small>очищены на поле</small></div>
          <span class="m3-drain-equals" aria-hidden="true">=</span>
          <div><span class="m3-drain-illustration"><img src="${import.meta.env.BASE_URL}ui/penpot-match3/drained-hex.png" width="58" height="52" alt=""></span><b>1 клетка острова</b><small>осушена</small></div>
        </div>
        <button type="button" class="m3-primary" data-action="dismiss-drain-intro">Понятно</button>
      </section></div>`;
    }
    const theme = screen === "game" && shift ? shift.theme : selectedTheme;
    const details = {
      noEnergy: { icon: "energy", title: "Нужно больше энергии", body: "Молния доступна при достаточном энергоснабжении острова. Пока можно собирать обычные ряды.", action: "Понятно" },
      noCharges: { icon: "energy", title: "Молния уже использована", body: "В этой смене заряд закончился. Продолжай собирать ряды. Новый заряд будет в следующей смене.", action: "Понятно" },
      storageFull: { icon: "box", title: `Склад ${theme.resourceName} заполнен`, body: "Потрать накопленное или построй ещё склад. Смена станет доступна, когда освободится место.", action: "Понятно" },
      noWorkers: { icon: "worker", title: "Нужны работники", body: "В «Поселении» открой постройки, выбери нужное здание и назначь хотя бы одного жителя.", action: "Понятно" },
      hint: { icon: "hint", title: "Как найти ход", body: "Найди две одинаковые фишки рядом. Поменяй соседнюю фишку так, чтобы собрать ряд из трёх или больше.", action: "Понятно" },
    } as const;
    let content: string;
    if (modal === "pause") {
      const isDrain = !!shift?.wet?.dedicated;
      const pauseStatus = activeRun?.pendingPause ? "Сохраняем прогресс…" : isDrain ? "Осушение учтём в итогах" : "Добыча сохранится";
      const saving = activeRun?.pendingPause ? " disabled" : "";
      const detail = isDrain ? "Продолжи или заверши сейчас. Каждая очищенная пара мокрых ячеек возвращает клетку острова." : "Продолжи или заверши сейчас. Вся собранная добыча останется у тебя.";
      content = `<button class="m3-secondary m3-pause-rules" data-action="rules"${saving}>Правила</button><h2>Смена на паузе</h2><p>${detail}</p><strong class="m3-modal-resource">${art(isDrain ? "waterDrop" : "backpack", "m3-inline-art")}<span aria-live="polite">${pauseStatus}</span></strong><button class="m3-primary" data-action="resume"${saving}>Продолжить смену</button><button class="m3-secondary" data-action="finish"${saving}>Завершить смену</button>`;
    } else if (modal === "rules") {
      const instructions = shift?.wet?.dedicated
        ? "<p>Собирай ряды на мокрых ячейках. Каждые две очищенные ячейки возвращают одну клетку острова.</p><p>Ещё по одной клетке можно вернуть за выполненный план и верный ответ после смены.</p>"
        : `<p>Каждая главная фишка даёт 1 ресурс. План даёт +${planBonus}. За верный ответ начисляется ещё +${tripledPlanBonus - planBonus} при выполненном плане или +${planBonus} без плана.</p><p>В раскопках опусти амфору до нижнего края. Находка открывает участок, бонус выдаётся едой. Глубина сохраняется.</p>`;
      content = `<h2>Как играть</h2><div class="m3-rules-example">${art("rulesApples", "m3-rules-art")}</div><p>Нажми на фишку, затем на соседнюю. Три одинаковых по горизонтали или вертикали исчезают. Неудачный обмен не тратит ход.</p>${instructions}<button class="m3-primary" data-action="close-modal">Понятно, играем!</button>`;
    } else {
      const info = details[modal];
      content = `<div class="m3-modal-icon">${art(info.icon)}</div><h2>${info.title}</h2><p>${info.body}</p><button class="m3-primary" data-action="close-modal">${info.action}</button>`;
    }
    return `<div class="m3-modal-backdrop" role="presentation"><section class="m3-modal m3-modal--${modal}" role="dialog" aria-modal="true" aria-label="${modal === "pause" ? "Смена на паузе" : modal === "rules" ? "Как играть" : details[modal].title}">${content}</section></div>`;
  }

  function hubCard(id: ShiftId, resource: string) {
    const { icon, title } = matchThreeThemes[id];
    const rules = serverShifts.find((item) => item.shiftId === id);
    const reason = rules?.reasons[0]?.code;
    let detail = resource;
    if (!preview && !rules) detail = "Загружаем условия…";
    else if (reason === "building_required") detail = "Построй в поселении";
    else if (reason === "archaeologist_required") detail = "Пригласи археолога";
    else if (reason === "no_workers") detail = "Назначь работников";
    else if (reason === "warehouse_full") detail = "Склад заполнен";
    else if (id !== "dig" && rules) detail = `${resource} · ${workersLabel(rules.assignedWorkers)}`;
    else if (id !== "dig" && preview) detail = `${resource} · ${workersLabel(id === "mine" ? 1 : 2)}`;
    const iconArt = renderMatch3Chip(id, icon, "m3-card-icon");
    return `<button class="m3-work-card" data-action="brief" data-shift="${id}">${iconArt}<span><b>${title}</b><small>${detail}</small></span><i>${controlIcon("next")}</i></button>`;
  }

  function renderHub() {
    root.innerHTML = `<section class="m3-screen m3-hub${nightClass()}">
      <header class="m3-header"><button class="m3-icon-button" data-action="close" aria-label="Вернуться на остров">${controlIcon("back")}</button><div><h1>Рабочие смены</h1><p>Ресурсы для твоего острова</p></div></header>
      <main><section class="m3-hub-intro"><b>Откуда берутся ресурсы?</b><p>Работники добывают их каждый час даже без смен. Собирай фишки, чтобы получить больше.</p></section>
        ${hubCard("sawmill", "Дерево")}
        ${hubCard("farm", "Еда")}
        ${hubCard("quarry", "Камень")}
        ${hubCard("mine", "Железо")}
        ${hubCard("dig", "Новый участок · древняя находка")}
      </main>
      <footer class="m3-screen-actions"><button class="m3-secondary" data-action="close">На остров</button></footer>
    </section>`;
  }

  function renderBrief() {
    const theme = selectedTheme;
    const { amount, limit } = stockFor(theme.id);
    const rules = serverShifts.find((item) => item.shiftId === theme.id);
    if (!preview && (!rules || !warehouse)) {
      root.innerHTML = `<section class="m3-screen m3-brief${nightClass()}"><p role="status">Загружаем условия смены…</p></section>`;
      return;
    }
    const digTarget = rules?.goal.targetDepth ?? 6;
    const moveDescription = theme.kind === "resource" && rules ? shiftMovesDescription(rules) : theme.workers;
    const goalText =
      theme.kind === "dig"
        ? "Опусти амфору к нижнему краю"
        : `Собери ${theme.goal} ${theme.resourcePlural}`;
    const bonusText =
      theme.kind === "dig"
        ? `Находка даёт +${theme.bonus} еды. За верный ответ после смены можно получить ещё +${tripledPlanBonus - theme.bonus} еды.`
        : `План даёт +${theme.bonus} ${theme.resourceName}. За верный ответ после выполненного плана можно получить ещё +${tripledPlanBonus - theme.bonus} ${theme.resourceName}.`;
    root.innerHTML = `<section class="m3-screen m3-brief${nightClass()}">
      <header class="m3-header"><button class="m3-icon-button" data-action="hub" aria-label="К списку смен">${controlIcon("back")}</button><div><h1>${theme.title}</h1><p>Перед началом</p></div></header>
      <main class="m3-brief-main"><section class="m3-brief-hero">${renderMatch3Chip(theme.id, theme.icon, "m3-brief-icon")}<div><b>${theme.subtitle}</b><p>Смена приносит ресурсы на остров</p></div></section>
        <section class="m3-goal-card"><b>${goalText}</b><p>${bonusText}</p></section>
        <section class="m3-move-card"><div><b>Ходов в смене</b><strong>${theme.moves}</strong></div><p>${moveDescription}</p></section>
        ${theme.kind === "dig" ? stockCard(theme, "Глубина раскопок", savedDigDepth, digTarget) : stockCard(theme, "На складе", amount, limit)}
        <p class="m3-note">${theme.kind === "dig"
          ? `Глубина сохранится, даже если не успеешь. За верный ответ можно получить +${planBonus} еды.`
          : `Если не соберёшь ${theme.goal} ${theme.resourcePlural}, добыча останется у тебя. За верный ответ можно получить ещё +${planBonus} ${theme.resourceName}.`}</p>
      </main>
      <footer class="m3-screen-actions"><button class="m3-primary" data-action="start">Начать смену</button></footer>
    </section>`;
  }

  function renderGame() {
    if (!shift) return;
    const theme = shift.theme;
    const isDig = theme.kind === "dig";
    const dedicated = !!shift.wet?.dedicated;
    const { current, progress } = gameProgress(shift);
    const goalArt = dedicated
      ? art("waterDrop", "m3-resource-art")
      : renderMatch3Chip(theme.id, isDig ? "pot" : theme.mainChip, "m3-resource-art");
    root.innerHTML = `<section class="m3-screen m3-game${nightClass()}" data-shift="${theme.id}">
      <header class="m3-game-heading">
        <h1>${theme.title}</h1>
        <button class="m3-shift-button" data-action="pause">${shiftControl("pause")}Пауза</button>
        <p data-match-banner>${gameContext()}</p>
      </header>
      <main>
        <section class="m3-game-panel" aria-label="Цель и поле смены">
          <div class="m3-game-stats">
            <div class="m3-progress">${goalArt}<div class="m3-goal-text">
              <small>${theme.mainChipName}</small><b data-match-amount>${current} / ${theme.goal}</b>
              <i><em data-match-progress style="width:${Math.min(100, progress * 100)}%"></em></i>
              ${isDig ? "<small>Опусти к нижнему краю</small>" : ""}
            </div></div>
            <div class="m3-moves"><b data-match-moves>${shift.moves}</b><small data-match-moves-label>${movesLabel(shift.moves)}</small></div>
          </div>
          <div class="m3-board" role="grid" aria-label="Игровое поле 8 на 8"></div>
        </section>
        <div class="m3-actions">
          <div class="m3-reward-note"><small>${dedicated ? "За план смены" : isDig ? "Награда" : "Бонус за цель"}</small><strong>${dedicated ? "+1 клетка" : isDig ? `Участок и +${theme.bonus} еды` : `+${theme.bonus} ${theme.resourceName}`}</strong></div>
          <button class="m3-shift-button" data-action="hint">${shiftControl("hint")}Подсказка</button>
          <button class="m3-shift-button m3-lightning${shift.lightningCharges > 0 ? " is-powered" : ""}" data-action="lightning" aria-pressed="${shift.lightningArmed}"${theme.id !== "sawmill" || dedicated ? " disabled" : ""}>${shiftControl("lightning")}<span data-lightning-label>${lightningLabel()}</span></button>
        </div>
        ${shift.wet && !dedicated ? drainCard(`Осушение · ${shift.wet.cleared} / ${shift.wet.target}`, "Убери воду с двух ячеек и верни 1 клетку острова.") : ""}
      </main>
    </section>`;
    updateBoard(root.querySelector<HTMLElement>(".m3-board")!);
  }

  function drainCard(title: string, detail: string) {
    return `<section class="m3-drain-card">${art("waterDrop", "m3-drain-art")}<div><b data-wet-count>${title}</b><small>${detail}</small></div></section>`;
  }

  function renderResult() {
    if (!result) return;
    const { theme, reward, digFound, drain, quiz, questionOpen } = result;
    const answer = quiz.status === "answered" ? quiz.feedback : undefined;
    const dedicated = !!drain?.dedicated;
    const asking = questionOpen && !answer;
    const { amount, limit } = stockFor(theme.id);
    const drained = drain ? drain.byClearing + drain.byPlan + (answer?.drainedCells ?? 0) : 0;
    const remaining = answer?.floodedCount ?? drain?.remaining ?? 0;
    const title = dedicated ? "Смена завершена" : digFound ? "Участок открыт!" : reward.reachedGoal ? "План смены выполнен!" : "Смена завершена";
    const icon = dedicated ? "island" : digFound ? "amphora" : reward.reachedGoal ? "win" : "basket";
    const detail = dedicated
      ? remaining ? `Осушено ${drained} из ${drain.target} клеток.` : floodRemaining(0)
      : digFound ? "Амфора в коллекции острова."
      : theme.kind === "dig" ? "Глубина раскопок сохранена."
      : reward.reachedGoal ? "Добыча и премия учтены на складе." : "Добыча за смену учтена на складе.";

    const drainageCard = dedicated ? `<section class="m3-result-card">
      <div><small>За очищенные ячейки</small><b>${islandCellCount(drain.byClearing)}</b></div>
      ${drain.byPlan ? `<div><small>За выполненный план</small><b>+${islandCellCount(drain.byPlan)}</b></div>` : ""}
      ${answer?.drainedCells ? `<div><small>За верный ответ</small><b>+${islandCellCount(answer.drainedCells)}</b></div>` : ""}
      <div class="m3-result-total"><small>Возвращено острову</small><b>${drained} / ${drain.target}</b></div>
    </section>` : "";
    const sideDrain = drain && !dedicated && drain.byClearing
      ? drainCard(drainedTitle(drain.byClearing), floodRemaining(remaining)) : "";
    const stock = limit > 0 && !asking ? stockCard(theme, dedicated ? "Дерево на складе" : "Всего на складе", amount, limit) : "";
    root.innerHTML = `<section class="m3-screen m3-result${asking ? " m3-result--question" : ""}${nightClass()}">
      <header class="m3-header"><button class="m3-icon-button" data-action="close" aria-label="Вернуться на остров">${controlIcon("back")}</button>
        <div><h1>${dedicated ? "Осушение" : theme.title}</h1><p>Итоги смены</p></div></header>
      <main>
        <section class="m3-result-hero">
          ${asking ? "" : `<span class="m3-result-icon">${art(icon)}</span>`}
          <h2>${title}</h2><p class="m3-lead">${detail}</p>
        </section>
        ${drainageCard}
        ${!dedicated || reward.credited || reward.overflow ? renderResourceReward(result, answer) : ""}
        ${stock}${sideDrain}
        ${!dedicated || drain.remaining > 0 || answer ? '<section class="m3-result-quiz" data-result-quiz aria-label="Бонус за ответ"></section>' : ""}
      </main>
      <footer class="m3-screen-actions">
        <button class="m3-primary" data-action="close">${asking ? "Пропустить и вернуться на остров" : "На остров"}</button>
        ${asking ? "" : dedicated && remaining
          ? '<button class="m3-secondary" data-action="drain">Ещё одна смена</button>'
          : '<button class="m3-secondary" data-action="hub">Выбрать смену</button>'}
      </footer>
    </section>`;
    renderResultQuiz();
  }

  function rewardResource(theme: MatchThreeTheme) {
    return theme.id === "dig" ? "еды" : theme.resourceName;
  }

  function renderResourceReward({ theme, reward, drain }: ResultState, answer?: Match3Answer) {
    const resource = rewardResource(theme);
    const bonus = drain?.dedicated ? undefined : answer;
    const credited = reward.credited + (bonus?.credited ?? 0);
    const overflow = reward.overflow + (bonus?.overflow ?? 0);
    const baseBonusLabel = theme.kind === "dig" ? "Премия за находку" : "Премия за план";
    return `<section class="m3-result-card">
      ${theme.kind !== "dig" ? `<div><small>Собрано ${resource}</small><b>${reward.collected}</b></div>` : ""}
      ${reward.bonus ? `<div><small>${baseBonusLabel}</small><b>+${reward.bonus}</b></div>` : ""}
      ${bonus?.extraBonus ? `<div><small>Бонус за верный ответ</small><b>+${bonus.extraBonus}</b></div>` : ""}
      <div class="m3-result-total"><small>Начислено на склад · ${resourceLabels[resources[theme.id]]}</small><b>${credited}</b></div>
      ${overflow ? `<small>Не поместилось на склад: ${overflow} ед. ${resource}.</small>` : ""}
    </section>`;
  }

  function floodRemaining(count: number) {
    return count === 0 ? "Возвращены все клетки острова." : `На острове ещё ${islandCellCount(count)} под водой.`;
  }

  function renderResultQuiz() {
    const slot = root.querySelector<HTMLElement>("[data-result-quiz]");
    if (!slot || !result) return;
    const { quiz, reward, drain, theme, questionOpen } = result;
    const dedicated = !!drain?.dedicated;
    const resource = rewardResource(theme);
    const extra = reward.reachedGoal ? Math.max(0, tripledPlanBonus - reward.bonus) : planBonus;
    const { amount, limit } = stockFor(theme.id);
    const space = Math.max(0, limit - amount);
    const icon = dedicated
      ? renderArt(`${import.meta.env.BASE_URL}ui/penpot-match3/drained-hex.png`, "m3-bonus-icon")
      : resourceArt(theme, "m3-bonus-icon");
    const bonus = (label: string) => `<strong class="m3-bonus">${icon}${label}</strong>`;
    const submitting = quiz.status === "answering";
    root.querySelectorAll<HTMLButtonElement>('.m3-result [data-action="close"]').forEach(button => {
      button.disabled = submitting || busy;
    });

    if (quiz.status === "answered") {
      const { feedback } = quiz;
      let title = feedback.correct ? "Верно!" : "Ответ неверный";
      if (dedicated && feedback.drainedCells) title = `Верно! Осушена ещё ${bonus("1 клетка")}`;
      else if (feedback.correct && !dedicated) {
        if (feedback.credited) title = `Верно! Начислено ещё ${bonus(`${feedback.credited} ед. ${resource}`)}`;
        else if (feedback.overflow) title = "Верно! Склад заполнен";
      }
      const retained = !feedback.correct && !dedicated ? ` За смену на склад уже начислено ${reward.credited} ед. ${resource}.` : "";
      const correctAnswer = !feedback.correct && feedback.correctAnswer && !feedback.explanation.includes(feedback.correctAnswer)
        ? `Верный ответ: ${feedback.correctAnswer}. ` : "";
      slot.innerHTML = `<h3 id="m3-quiz-title" tabindex="-1">${title}</h3>
        <p>${escapeText(correctAnswer + feedback.explanation)}${retained}</p>`;
      return;
    }
    const available = limit > 0 ? Math.min(space, extra) : extra;
    const offer = dedicated
      ? `Ответь правильно и осуши ещё ${bonus("1 клетку острова")}.`
      : available === 0 ? "Склад заполнен. Можно проверить свои знания без награды."
      : `Ответь правильно и получи ещё ${bonus(`${available} ед. ${resource}`)}.`;
    const capacity = !dedicated && available > 0 && available < extra
      ? `<p>Из бонуса в ${extra} ед. на склад поместится только ${available}.</p>` : "";
    if (!questionOpen) {
      slot.innerHTML = `<h3>${!dedicated && !available ? "Вопрос смены" : "Бонус за ответ"}</h3><p>${offer}</p>${capacity}
        <button type="button" class="m3-secondary" data-action="open-question">Открыть вопрос</button>`;
      return;
    }
    const retained = dedicated ? "Осушённые клетки сохранятся при любом ответе." : "Начисленная награда сохранится при любом ответе.";
    const caption = dedicated ? bonus("+1 клетка острова") : bonus(`+${available} ед. ${resource}`);
    slot.innerHTML = `<h3 id="m3-quiz-title" tabindex="-1">${dedicated || available ? `Бонус за ответ ${caption}` : "Склад заполнен"}</h3>
      <p>${retained}</p>${capacity}`;
    if (!("card" in quiz)) {
      slot.insertAdjacentHTML("beforeend", quiz.status === "loading"
        ? '<p role="status">Загружаем вопрос…</p>'
        : '<p role="status">Не удалось загрузить вопрос.</p><button type="button" class="m3-secondary" data-action="retry-quiz">Загрузить снова</button>');
      return;
    }

    const answers = quiz.card.answers.map((answer, index) => {
      const number = index + 1;
      return `<label class="m3-quiz-option"><input type="radio" name="answer" value="${number}"
        ${quiz.selectedAnswer === number ? "checked" : ""}${quiz.status !== "ready" ? " disabled" : ""}><span>${escapeText(answer)}</span></label>`;
    }).join("");
    slot.insertAdjacentHTML("beforeend", `<form data-quiz-form>
      <fieldset class="m3-quiz-answers"><legend>${escapeText(quiz.card.question)}</legend>${answers}</fieldset>
      ${quiz.status === "retry"
        ? '<p role="status">Не удалось проверить ответ.</p><button type="button" class="m3-secondary" data-action="retry-answer">Отправить ещё раз</button>'
        : `<button type="submit" class="m3-secondary"${!quiz.selectedAnswer || submitting ? " disabled" : ""}>${submitting ? "Проверяем ответ…" : "Проверить ответ"}</button>`}
    </form>`);
  }

  function render() {
    if (screen === "hub") renderHub();
    else if (screen === "brief") renderBrief();
    else if (screen === "game") renderGame();
    else renderResult();
    const panel = root.querySelector(".m3-screen");
    panel?.insertAdjacentHTML("beforeend", overlay());
    if (modal === "drainIntro" && !issue) {
      panel?.querySelectorAll<HTMLElement>(":scope > header, :scope > main").forEach(element => { element.inert = true; });
      if (!busy) panel?.querySelector<HTMLButtonElement>('[data-action="dismiss-drain-intro"]')?.focus({ preventScroll: true });
    }
    if (busy) lockControls();
  }

  function clearAnimation() {
    presentationBoard = undefined;
    clearing = [];
    dropping = [];
    swapping = undefined;
    boardPhase = undefined;
  }

  function rememberRun(run?: LocalRun) {
    activeRun = run;
    if (!storageKey) return;
    writeShift(storageKey, run && JSON.stringify(run));
  }

  function readLocalRun(): LocalRun | undefined {
    if (!storageKey) return undefined;
    try {
      const run = JSON.parse(readShift(storageKey) ?? "null") as LocalRun | null;
      if (run && typeof run.runId === "string" && run.goal && Number.isInteger(run.movesLeft) &&
          Object.hasOwn(matchThreeThemes, run.shiftId) && run.board.length === boardSize &&
          run.board.every((row) => row.length === boardSize && row.every((chip) => matchThreeThemes[run.shiftId].chips.includes(chip)))) {
        return run;
      }
    } catch {
      // Повреждённое сохранение этой вкладки не мешает открыть список смен.
    }
    return undefined;
  }

  function rememberResult(runId?: string) {
    if (!storageKey) return;
    try {
      if (runId) sessionStorage.setItem(`${storageKey}:result`, runId);
      else sessionStorage.removeItem(`${storageKey}:result`);
    } catch {
      // Итоги остаются открытыми до обновления вкладки.
    }
  }

  function isOpenResult(runId: string) {
    try {
      return storageKey !== undefined && sessionStorage.getItem(`${storageKey}:result`) === runId;
    } catch {
      return false;
    }
  }

  function drainIntroKey() {
    return storageKey && `${storageKey}:drain-intro`;
  }

  function runModal(run: LocalRun): Modal {
    if (run.paused) return "pause";
    if (!run.wet?.dedicated || run.pending || shiftEnded(run)) return undefined;
    const key = drainIntroKey();
    if (key && !seenDrainIntros.has(key) && readShift(key) !== "1") return "drainIntro";
    return undefined;
  }

  function showRun(run: LocalRun) {
    const bonus = serverShifts.find((item) => item.shiftId === run.shiftId)?.goal.bonus ?? run.goal.bonus;
    const base = themeFor(run.shiftId, { goal: { ...run.goal, bonus }, moves: run.movesTotal });
    const theme = run.wet?.dedicated ? drainageTheme(base, run.wet.target) : base;
    selectedTheme = theme;
    shift = {
      theme,
      board: run.board,
      moves: run.movesLeft,
      collected: run.collected,
      digDepth: run.digDepth,
      digTarget: run.goal.targetDepth ?? 6,
      amphora: theme.kind === "dig" ? amphoraAtDepth(run.digDepth) : null,
      lightningCharges: run.chargesLeft,
      lightningEnabled: run.lightningEnabled,
      lightningArmed: false,
      wet: run.wet,
    };
    selected = undefined;
    hint = [];
    modal = runModal(run);
    screen = "game";
  }

  function drainageTheme(base: MatchThreeTheme, target: number): MatchThreeTheme {
    return {
      ...base,
      title: "Осушение",
      mainChipName: "Мокрые ячейки",
      kind: "drain",
      goal: target,
      bonus: 0,
      contextText: "До 5 клеток острова за смену",
    };
  }

  function showResult(saved: Match3Result, restored = false) {
    rememberRun();
    rememberResult(saved.runId);
    selectedTheme = themeFor(saved.shiftId, serverShifts.find((item) => item.shiftId === saved.shiftId));
    result = {
      runId: saved.runId,
      theme: selectedTheme,
      digFound: saved.shiftId === "dig" && saved.goalReached,
      questionOpen: false,
      quiz: { status: "loading" },
      drain: saved.drain ?? undefined,
      reward: {
        collected: saved.collected,
        bonus: saved.bonus,
        credited: saved.credited,
        overflow: saved.overflow,
        reachedGoal: saved.goalReached,
      },
    };
    if (!restored && saved.serverSavedAt >= serverSavedAt) {
      serverSavedAt = saved.serverSavedAt;
      warehouse = saved.warehouse;
      if (saved.dig) savedDigDepth = saved.dig.savedDepth;
      if (saved.drain) floodedCount = saved.drain.remaining;
      publishWarehouse();
    }
    if (!restored && saved.dig?.revealedCell) {
      window.dispatchEvent(new CustomEvent("match3:cell-revealed", { detail: saved.dig.revealedCell }));
    }
    if (!restored && saved.drain && (saved.drain.byClearing || saved.drain.byPlan)) {
      window.dispatchEvent(new Event("match3:world-changed"));
    }
    modal = undefined;
    screen = "result";
    root.scrollTop = 0;
    if (!root.hidden && (!saved.drain?.dedicated || saved.drain.remaining)) void loadResultQuiz(result);
  }

  async function loadResultQuiz(currentResult: ResultState) {
    currentResult.quiz = { status: "loading" };
    renderResultQuiz();
    try {
      const { answer, ...card } = await match3Api.question(currentResult.runId);
      if (answer) currentResult.quiz = acceptAnswer(card, answer);
      else currentResult.quiz = { status: "ready", card };
    } catch {
      currentResult.quiz = { status: "unavailable" };
    }
    if (result !== currentResult || screen !== "result" || root.hidden) return;
    if (currentResult.quiz.status === "answered") {
      render();
      root.querySelector<HTMLElement>("#m3-quiz-title")?.focus({ preventScroll: true });
    } else renderResultQuiz();
  }

  function acceptAnswer(card: Match3Question, feedback: Match3Answer): ResultQuiz {
    if (feedback.serverSavedAt >= serverSavedAt) {
      serverSavedAt = feedback.serverSavedAt;
      warehouse = feedback.warehouse;
      if (feedback.floodedCount != null) floodedCount = feedback.floodedCount;
      publishWarehouse();
    }
    return { status: "answered", card, feedback };
  }

  async function submitAnswer(currentResult: ResultState, card: Match3Question, selectedAnswer: number) {
    currentResult.quiz = { status: "answering", card, selectedAnswer };
    renderResultQuiz();
    try {
      const feedback = await match3Api.answer(currentResult.runId, card.id, selectedAnswer);
      currentResult.quiz = acceptAnswer(card, feedback);
      if (feedback.drainedCells) window.dispatchEvent(new Event("match3:world-changed"));
    } catch (error) {
      if (error instanceof Match3ApiError && ["wrong_question", "idempotency_conflict"].includes(error.code)) {
        void loadResultQuiz(currentResult);
        return;
      }
      currentResult.quiz = { status: "retry", card, selectedAnswer };
    }
    if (result !== currentResult || screen !== "result" || root.hidden) return;
    if (currentResult.quiz.status === "answered") {
      render();
      root.querySelector<HTMLElement>("#m3-quiz-title")?.focus();
    }
    else {
      renderResultQuiz();
      root.querySelector<HTMLElement>('[data-action="retry-answer"]')?.focus();
    }
  }

  async function loadState(next: "hub" | "brief" | "drain" = "hub") {
    const state = await match3Api.state(next === "brief" ? selectedBuildingId : undefined);
    if (requestedDrain) next = "drain";
    requestedDrain = false;
    const key = "match3:run:" + state.playerId;
    const currentRun = key === storageKey ? activeRun : undefined;
    storageKey = key;
    const local = readLocalRun() ?? currentRun;
    serverSavedAt = state.serverSavedAt;
    warehouse = state.warehouse;
    serverShifts = state.shifts;
    savedDigDepth = state.digDepth;
    floodedCount = state.floodedCount ?? 0;
    window.dispatchEvent(new CustomEvent("island:economy", { detail: { metrics: state.islandMetrics } }));
    window.dispatchEvent(new CustomEvent("island:statistics-unread", { detail: state.statisticsUnreadDay }));
    excavationSiteId = state.excavation?.siteId;
    clearAnimation();
    publishWarehouse();

    const serverRun = state.activeRun;
    const finished = local && state.lastResult?.runId.replaceAll("-", "") === local.runId.replaceAll("-", "");
    const useLocal = local && !finished && (local.pending || local.pendingPause || (serverRun
      ? serverRun.runId === local.runId && serverRun.revision === local.legacyRevision
      : local.legacyRevision === undefined && (local.shiftId !== "dig" ||
        (local.excavationSiteId === excavationSiteId && local.digStartDepth === savedDigDepth))));
    if (useLocal) {
      rememberRun(local);
      showRun(local);
      if (!root.hidden) {
        if (local.pending || shiftEnded(local)) await saveResult();
        else if (local.pendingPause) await savePause();
      }
    } else if (serverRun) {
      const rules = state.shifts.find((item) => item.shiftId === serverRun.shiftId);
      const run: LocalRun = {
        runId: serverRun.runId, shiftId: serverRun.shiftId, board: serverRun.board, goal: serverRun.goal,
        movesLeft: serverRun.movesLeft, chargesLeft: serverRun.chargesLeft, collected: serverRun.collected,
        digDepth: serverRun.digDepth, legacyRevision: serverRun.revision,
        excavationSiteId: serverRun.shiftId === "dig" ? excavationSiteId : undefined,
        digStartDepth: serverRun.shiftId === "dig" ? savedDigDepth : undefined,
        movesTotal: serverRun.wet?.dedicated ? drainageMoves : rules?.moves ?? serverRun.movesLeft,
        lightningEnabled: !serverRun.wet?.dedicated && (rules?.charges ?? serverRun.chargesLeft) > 0,
        paused: serverRun.clientManaged,
        wet: serverRun.wet ?? undefined,
      };
      rememberRun(run);
      showRun(run);
    } else if (next === "hub" && state.lastResult && ((finished && local.pending) || isOpenResult(state.lastResult.runId))) {
      showResult({ ...state.lastResult, warehouse, serverSavedAt }, true);
    } else {
      rememberRun();
      rememberResult();
      const id = selectedTheme.id;
      selectedTheme = themeFor(id, serverShifts.find((item) => item.shiftId === id));
      modal = undefined;
      screen = next === "brief" ? "brief" : "hub";
      result = undefined;
      if (next === "drain") {
        if (floodedCount) startShift(true);
        else issue = { message: "На острове сейчас нет подтопленных клеток." };
      }
    }
  }

  function shiftEnded(run: LocalRun) {
    if (run.wet?.dedicated) return run.movesLeft === 0 || run.wet.cleared === run.wet.target;
    return run.movesLeft === 0 || (run.shiftId === "dig"
      ? run.digDepth >= (run.goal.targetDepth ?? 6)
      : run.collected >= run.goal.target);
  }

  const errorModals: Partial<Record<string, Modal>> = {
    warehouse_full: "storageFull",
    no_workers: "noWorkers",
    no_charges: "noCharges",
    no_energy: "noEnergy",
  };

  function lockControls() {
    if (root.hidden) return;
    root.querySelectorAll<HTMLButtonElement>("button:not([data-cell])").forEach(button => { button.disabled = true; });
    const start = root.querySelector('[data-action="start"]');
    if (start) start.textContent = "Загружаем смену…";
    const moves = root.querySelector(".m3-brief .m3-move-card");
    if (moves) {
      moves.querySelector("strong")!.textContent = "…";
      moves.querySelector("p")!.textContent = "Проверяем условия смены…";
    }
  }

  async function perform(operation: () => Promise<void>, animate = false) {
    if (busy) return;
    const controls = animate ? root.querySelectorAll<HTMLButtonElement>(".m3-shift-button:enabled") : undefined;
    busy = true;
    issue = undefined;
    root.setAttribute("aria-busy", "true");
    lockControls();
    try {
      await operation();
    } catch (error) {
      const retry = activeRun?.pending ? saveResult : activeRun?.pendingPause ? savePause : undefined;
      if (error instanceof Match3ApiError && error.retryable) {
        issue = {
          message: "Сервер не ответил. Попробуй ещё раз.",
          retry: retry ?? operation,
        };
      } else if (error instanceof Match3ApiError && retry && [
        "stale_revision", "active_run", "excavation_changed", "idempotency_conflict", "run_finished",
      ].includes(error.code)) {
        rememberRun();
        try {
          await loadState();
          issue = { message: "Состояние смены изменилось в другой вкладке. Данные обновлены." };
        } catch {
          issue = { message: "Не удалось обновить список смен.", retry: loadState };
        }
      } else if (error instanceof Match3ApiError && errorModals[error.code] && !retry) {
        modal = errorModals[error.code];
      } else {
        if (!(error instanceof Match3ApiError)) console.error(error);
        issue = {
          message: activeRun?.pending
            ? "Не удалось сохранить итог смены."
            : activeRun?.pendingPause ? "Не удалось сохранить прогресс смены." : "Не удалось загрузить рабочие смены.",
          retry: retry ?? loadState,
        };
      }
    } finally {
      busy = false;
      root.removeAttribute("aria-busy");
      clearAnimation();
      if (controls && screen === "game" && !modal && !issue) {
        controls.forEach(button => { button.disabled = false; });
        updateGameFrame();
      } else {
        render();
      }
    }
  }

  function startShift(dedicated = false) {
    const id = dedicated ? "sawmill" : selectedTheme.id;
    const rules = serverShifts.find((item) => item.shiftId === id);
    if (!rules || (!dedicated && !rules.available)) {
      const reason = rules?.reasons[0];
      modal = reason && errorModals[reason.code];
      if (!modal) issue = { message: reason?.code === "no_excavation_site"
        ? "Сейчас нет доступного участка для раскопок."
        : reason?.message ?? "Не удалось загрузить правила смены.", retry: () => loadState("brief") };
      render();
      return;
    }
    const buildingId = selectedBuildingId ?? rules.buildingId;
    if (!dedicated && buildingId) {
      const key = newMatch3RunId();
      void perform(async () => {
        const started = await match3Api.startBuilding(id, buildingId, key);
        const run: LocalRun = {
          runId: started.runId, shiftId: started.shiftId, goal: started.goal,
          board: started.board, movesLeft: started.movesLeft, movesTotal: started.movesLeft,
          chargesLeft: started.chargesLeft, lightningEnabled: started.chargesLeft > 0,
          digDepth: started.digDepth, collected: started.collected, legacyRevision: started.revision,
          wet: started.wet ?? undefined,
        };
        rememberRun(run);
        showRun(run);
      });
      return;
    }
    const depth = id === "dig" ? savedDigDepth : 0;
    const amphora = id === "dig" ? amphoraAtDepth(depth) : null;
    const moves = dedicated ? drainageMoves : rules.moves;
    const charges = dedicated ? 0 : rules.charges;
    const run: LocalRun = {
      runId: newMatch3RunId(), shiftId: id, goal: rules.goal,
      board: createBoard(matchThreeThemes[id].chips, Math.random, boardSize, amphora),
      movesLeft: moves, movesTotal: moves, chargesLeft: charges,
      lightningEnabled: charges > 0, collected: 0, digDepth: depth,
      wet: id !== "dig" ? startWetProgress(floodedCount, dedicated) : undefined,
      excavationSiteId: id === "dig" ? excavationSiteId : undefined,
      digStartDepth: id === "dig" ? depth : undefined,
    };
    rememberRun(run);
    showRun(run);
    render();
  }

  function resultPayload(run: LocalRun): ClientResult {
    const { board, goal, movesTotal, lightningEnabled, pending, pendingPause, paused, ...payload } = run;
    return payload;
  }

  async function savePause() {
    if (!activeRun) return;
    const run = { ...activeRun, paused: true, pendingPause: true };
    rememberRun(run);
    modal = "pause";
    render();
    const saved = await match3Api.pause(resultPayload(run), run.board);
    if (run.shiftId === "dig") {
      savedDigDepth = saved.digDepth;
      excavationSiteId = saved.excavationSiteId ?? undefined;
    }
    rememberRun({
      ...run, runId: saved.runId, legacyRevision: saved.revision, pendingPause: undefined,
      excavationSiteId: saved.excavationSiteId ?? undefined,
      digStartDepth: run.shiftId === "dig" ? saved.digDepth : undefined,
    });
  }

  async function saveResult() {
    if (!activeRun) return;
    const run = activeRun;
    if (!run.pending) rememberRun({ ...run, pending: true });
    showResult(await match3Api.saveResult(resultPayload(run)));
  }

  const wait = (milliseconds: number) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));

  async function playSteps(steps: CascadeStep[]) {
    if (!shift) return;
    for (const step of steps) {
      swapping = undefined;
      if (step.cleared.length) {
        shift.amphora = step.amphoraBefore;
        presentationBoard = step.before;
        clearing = step.cleared;
        dropping = [];
        boardPhase = "clear";
        updateGameFrame();
        await wait(180);
      }
      clearing = [];
      presentationBoard = step.after;
      dropping = changedPositions(step.before, step.after);
      if (step.amphoraAfter && !samePosition(step.amphoraBefore, step.amphoraAfter)) {
        dropping.push(step.amphoraAfter);
      }
      boardPhase = "drop";
      shift.collected += step.earned;
      shift.wet = clearWetCells(shift.wet, step.cleared);
      shift.amphora = step.amphoraAfter;
      if (step.amphoraAfter) shift.digDepth = step.amphoraAfter.row - 1;
      updateGameFrame();
      await wait(300);
    }
  }

  function applyCascade(run: LocalRun, cascade: CascadeResult, movesLeft: number, chargesLeft: number) {
    const next: LocalRun = {
      ...run, board: cascade.board, movesLeft, chargesLeft,
      collected: run.collected + cascade.collected,
      digDepth: cascade.amphora ? cascade.amphora.row - 1 : 0,
      wet: clearWetCells(run.wet, cascade.steps.flatMap((step) => step.cleared)),
    };
    rememberRun(next);
    return next;
  }

  async function showCascade(next: LocalRun, steps: CascadeStep[]) {
    if (!shift) return;
    shift.moves = next.movesLeft;
    shift.lightningCharges = next.chargesLeft;
    await playSteps(steps);
    showRun(next);
    if (shiftEnded(next)) {
      clearAnimation();
      updateGameFrame();
      await saveResult();
    }
  }

  function useLightning() {
    const run = activeRun;
    if (!run || !shift || busy || run.pending || shiftEnded(run)) return;
    if (shift.lightningCharges < 1) {
      modal = shift.lightningEnabled ? "noCharges" : "noEnergy";
      render();
      return;
    }
    if (!selected) {
      shift.lightningArmed = true;
      hint = [];
      updateGameFrame();
      return;
    }
    const { row } = selected;
    selected = undefined;
    hint = [];
    shift.lightningArmed = false;
    const current = shift;
    return perform(async () => {
      const cascade = strikeRow(run.board, row, current.theme, Math.random, current.amphora, run.collected);
      const next = applyCascade(run, cascade, run.movesLeft, run.chargesLeft - 1);
      await showCascade(next, cascade.steps);
    }, true);
  }

  function playMove(from: Position, to: Position) {
    const run = activeRun;
    if (!run || !shift || busy || run.pending || shiftEnded(run) || samePosition(potPosition(), from) || samePosition(potPosition(), to)) return;
    if (shift.lightningArmed) {
      selected = to;
      return useLightning();
    }
    selected = undefined;
    hint = [];
    const current = shift;
    return perform(async () => {
      const move = attemptMove(run.board, from, to, current.theme, Math.random, current.amphora, run.collected);
      const next = move.accepted ? applyCascade(run, move, run.movesLeft - 1, run.chargesLeft) : run;
      presentationBoard = run.board;
      swapping = [from, to];
      boardPhase = "swap";
      updateGameFrame();
      await wait(180);
      if (move.accepted) {
        await showCascade(next, move.steps);
      } else {
        presentationBoard = move.swappedBoard;
        boardPhase = "return";
        updateGameFrame();
        await wait(160);
      }
    }, true);
  }

  function showHint() {
    if (!shift || !activeRun || activeRun.pending || shiftEnded(activeRun)) return;
    const { board, amphora, wet } = shift;
    const moves = findPossibleMoves(board, amphora);
    const drying = wet?.remaining.length ? moves.find(([from, to]) => {
      const matched = findMatches(swap(board, from, to), amphora);
      return clearWetCells(wet, matched) !== wet;
    }) : undefined;
    hint = drying ?? moves[0] ?? [];
    selected = undefined;
    shift.lightningArmed = false;
    updateGameFrame();
  }

  async function playCell(clicked: Position) {
    if (!shift || busy || samePosition(potPosition(), clicked)) return;
    if (shift.lightningArmed) {
      selected = clicked;
      void useLightning();
      return;
    }
    if (!selected || samePosition(selected, clicked) || !areAdjacent(selected, clicked)) {
      selected = samePosition(selected, clicked) ? undefined : clicked;
      hint = [];
      updateGameFrame();
      return;
    }
    await playMove(selected, clicked);
  }

  root.addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action], [data-cell]");
    if (!target || busy || result?.quiz.status === "answering" || ((issue || modal) && !target.closest(".m3-modal"))) return;
    const action = target.dataset.action;
    if (target.dataset.cell && shift) {
      const [row, column] = target.dataset.cell.split(":").map(Number);
      void playCell({ row, column });
      return;
    }
    if (action === "close") close();
    else if (action === "retry" && issue?.retry) {
      void perform(issue.retry);
      return;
    } else if (action === "close-issue") issue = undefined;
    else if (action === "open-question" && screen === "result" && result) {
      result.questionOpen = true;
      render();
      root.querySelector<HTMLElement>("#m3-quiz-title")?.focus();
      return;
    } else if (action === "retry-quiz") {
      if (screen === "result" && result?.quiz.status === "unavailable") void loadResultQuiz(result);
      return;
    } else if (action === "retry-answer") {
      if (screen === "result" && result?.quiz.status === "retry") {
        void submitAnswer(result, result.quiz.card, result.quiz.selectedAnswer);
      }
      return;
    }
    else if (action === "hub") {
      rememberResult();
      if (preview) {
        screen = "hub";
        result = undefined;
      }
      else {
        void perform(loadState);
        return;
      }
    }
    else if (action === "brief") {
      const id = target.dataset.shift as ShiftId;
      const rules = serverShifts.find((item) => item.shiftId === id);
      if (!preview && !rules?.available) {
        const reason = rules?.reasons[0];
        selectedTheme = themeFor(id, rules);
        modal = reason && errorModals[reason.code];
        if (!modal) issue = { message: reason?.message ?? "Не удалось загрузить условия смены." };
        render();
        return;
      }
      selectedBuildingId = undefined;
      selectedTheme = themeFor(id, rules);
      screen = "brief";
    } else if (action === "start") {
      if (!preview) startShift();
      return;
    } else if (action === "drain") {
      rememberResult();
      if (!preview) void perform(() => loadState("drain"));
      return;
    } else if (action === "pause") {
      if (activeRun) {
        void perform(savePause);
        return;
      }
      modal = "pause";
    } else if (action === "resume") {
      if (activeRun) {
        const run = { ...activeRun, paused: false };
        rememberRun(run);
        modal = runModal(run);
      } else modal = undefined;
    } else if (action === "dismiss-drain-intro" && modal === "drainIntro") {
      const key = drainIntroKey();
      if (key) {
        seenDrainIntros.add(key);
        writeShift(key, "1");
      }
      modal = undefined;
      render();
      root.querySelector<HTMLButtonElement>(".m3-board button:enabled")?.focus({ preventScroll: true });
      return;
    } else if (action === "close-modal") {
      modal = activeRun?.paused ? "pause" : undefined;
    }
    else if (action === "finish") {
      if (activeRun) void perform(saveResult);
      return;
    } else if (action === "rules") modal = "rules";
    else if (action === "lightning") {
      void useLightning();
      return;
    }
    else if (action === "hint" && shift) {
      showHint();
      return;
    }
    render();
  });

  root.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (busy || screen !== "result" || result?.quiz.status !== "ready" ||
        !input.matches('input[name="answer"]:checked') || !input.form?.matches("[data-quiz-form]")) return;
    const answer = Number(input.value);
    if (!Number.isInteger(answer) || answer < 1 || answer > result.quiz.card.answers.length) return;
    result.quiz.selectedAnswer = answer;
    input.form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled = false;
  });

  root.addEventListener("submit", (event) => {
    if (!(event.target as HTMLFormElement).matches("[data-quiz-form]")) return;
    event.preventDefault();
    if (busy || issue || modal || screen !== "result" || result?.quiz.status !== "ready") return;
    const { card, selectedAnswer } = result.quiz;
    if (selectedAnswer !== undefined) void submitAnswer(result, card, selectedAnswer);
  });

  root.addEventListener("pointerdown", (event) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>("[data-cell]");
    if (!cell || !shift || busy || issue || modal || cell.hasAttribute("disabled") || (event.pointerType === "mouse" && event.button !== 0)) return;
    const [row, column] = cell.dataset.cell!.split(":").map(Number);
    swipeStart = { position: { row, column }, clientX: event.clientX, clientY: event.clientY, pointerId: event.pointerId };
  });
  root.addEventListener("pointerup", (event) => {
    const start = swipeStart;
    swipeStart = undefined;
    if (!start || start.pointerId !== event.pointerId || !shift || busy || issue || modal) return;
    const target = positionFromSwipe(start.position, event.clientX - start.clientX, event.clientY - start.clientY, shift.board.length);
    if (!target) return;
    event.preventDefault();
    void playMove(start.position, target);
  });
  const cancelSwipe = () => { swipeStart = undefined; };
  root.addEventListener("pointercancel", cancelSwipe);
  window.addEventListener("resize", cancelSwipe);
  root.addEventListener("keydown", (event) => {
    if (event.key === "Tab" && modal === "drainIntro" && !issue && !busy) {
      event.preventDefault();
      root.querySelector<HTMLButtonElement>('[data-action="dismiss-drain-intro"]')?.focus();
    }
  });
  // Фиксированные состояния для визуальной проверки. В production ветка удаляется Vite.
  if (preview) {
    publishWarehouse();
    window.dispatchEvent(new CustomEvent("island:economy", { detail: { metrics: { happiness: 82 } } }));
    window.addEventListener("match3:preview", (event) => {
      const fixture = (event as CustomEvent<{
        theme: ShiftId; night: boolean; screen: Screen; modal?: Modal;
        board?: (ChipId | "digRock")[][]; moves?: number; collected?: number; depth?: number;
        charges?: number; lightningEnabled?: boolean; armed?: boolean; selected?: Position; hint?: Position[];
        clearing?: Position[]; stock?: number; won?: boolean; question?: Match3Question; answer?: Match3Answer; questionOpen?: boolean;
        wet?: WetProgress; drain?: DrainResult;
      }>).detail;
      if (busy) throw new Error("Дождитесь окончания анимации перед предпросмотром");
      document.body.classList.toggle("night", fixture.night);
      open();
      root.classList.add("m3-preview");
      selectedTheme = matchThreeThemes[fixture.theme];
      if (fixture.wet?.dedicated) selectedTheme = drainageTheme(selectedTheme, fixture.wet.target);
      screen = fixture.screen;
      modal = fixture.modal;
      const depth = fixture.depth ?? 0;
      shift = {
        theme: selectedTheme,
        board: fixture.board?.map((row) => row.map((chip) => chip === "digRock" ? "rock" : chip)) ?? createBoard(selectedTheme.chips),
        moves: fixture.moves ?? selectedTheme.moves, collected: fixture.collected ?? 0,
        digDepth: depth, digTarget: 6,
        amphora: selectedTheme.kind === "dig" ? amphoraAtDepth(depth) : null,
        lightningCharges: fixture.charges ?? 0,
        lightningEnabled: fixture.lightningEnabled ?? (fixture.charges ?? 0) > 0,
        lightningArmed: fixture.armed ?? false,
        wet: fixture.wet,
      };
      selected = fixture.selected;
      hint = fixture.hint ?? [];
      clearing = fixture.clearing ?? [];
      presentationBoard = undefined;
      dropping = [];
      swapping = undefined;
      boardPhase = undefined;
      if (fixture.theme !== "dig") {
        warehouse = { ...previewWarehouse, [resources[fixture.theme]]: { amount: fixture.stock ?? 120, limit: 200 } };
      }
      const reward = resultReward(fixture.won ? selectedTheme.goal : (fixture.collected ?? 0), selectedTheme);
      result = fixture.screen === "result" ? {
        runId: "",
        theme: selectedTheme, digFound: fixture.theme === "dig" && !!fixture.won,
        questionOpen: fixture.questionOpen ?? false,
        reward: { ...reward, credited: reward.total, overflow: 0 },
        drain: fixture.drain,
        quiz: fixture.question
          ? fixture.answer ? { status: "answered", card: fixture.question, feedback: fixture.answer } : { status: "ready", card: fixture.question }
          : { status: "unavailable" },
      } : undefined;
      render();
      root.scrollTop = 0;
    });
  }
  render();
  if (!preview) initialLoad = perform(loadState).finally(() => { initialLoad = undefined; });
  return (id: ShiftId, buildingId?: string) => open(false, id, buildingId);
}
