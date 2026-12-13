import type { ShiftId } from "./match3";
import type { ResourceId, Warehouse } from "./match3-api";
import { escapeText } from "./island-api";
import { settlementScreens, type SettlementAction, type SettlementBlock, type SettlementScreen } from "./settlement-screens";

export interface SettlementLayoutBlock extends Omit<SettlementBlock, "go"> {
  go?: string;
  disabled?: boolean;
  checked?: boolean;
  activeStep?: string;
  workerLimits?: { remove: boolean; add: boolean };
  tabActions?: readonly [string, string];
  alert?: boolean;
  statusIcon?: "check-circle" | "close" | "lock";
}

const artRoot = `${import.meta.env.BASE_URL}ui/penpot-settlement`;
const placementScreens = new Set<SettlementScreen>(["Placement", "InvalidPlacement", "PlaceWarehouse", "Move"]);
const resourceIds = ["wood", "food", "stone", "iron"] as const;
const resourceNames: Record<ResourceId, string> = { wood: "Дерево", food: "Еда", stone: "Камень", iron: "Железо" };
const buildingPortraits: Record<string, string> = { Л: "sawmill", Д: "house", Ф: "farm", В: "pump", Р: "residence", С: "store" };

function icon(name: string) {
  return `<span class="settle-icon" style="--icon: url('${artRoot}/${name}.svg')" aria-hidden="true"></span>`;
}

function portrait(name: string, size: number) {
  return `<img class="settle-portrait" src="${artRoot}/${name}.png" width="${size}" height="${size}" alt="">`;
}

function buildingPortrait(letter: string) {
  const file = `${artRoot}/avatar-${buildingPortraits[letter]}`;
  return `<span class="settle-building-portrait" style="--avatar: url('${file}-day.png'); --night-avatar: url('${file}-night.png')" aria-hidden="true"></span>`;
}

function progress(value: string, label: string) {
  const [amount, max] = value.split("/").map(Number);
  return `<progress class="settle-progress" value="${amount}" max="${max}" aria-label="${label}"></progress>`;
}

function action(go: string | undefined) {
  return go ? ` data-go="${escapeText(go)}"` : "";
}

function button(label: string, go: string, tone = "secondary") {
  return `<button type="button" class="settle-action settle-action--${tone}"${action(go)}>${label}</button>`;
}

function iconButton(name: string, label: string, attributes: string) {
  return `<button type="button" class="settle-icon-button" aria-label="${label}"${attributes}>${icon(name)}</button>`;
}

function row(title: string, subtitle: string, status?: string, tone?: string) {
  return `<span class="settle-row-copy"><strong>${title}</strong><small>${subtitle}</small>${status
    ? `<span class="settle-status${tone === "warning" ? " settle-warning" : ""}">${status}</span>` : ""}</span>`;
}

function blockContent(block: SettlementLayoutBlock, screen: SettlementScreen) {
  const text = block.text?.map(escapeText) ?? [];
  const [title, subtitle, description, stage, value, hint] = text;
  const go = action(block.go);
  const warning = block.tone === "warning" ? " settle-warning" : "";
  switch (block.type) {
    case "heading":
      return `<h1 tabindex="-1">${title}</h1>${subtitle ? `<span class="settle-stage">${subtitle}</span>` : ""}`;
    case "detail":
      return `${iconButton("arrow-back", "Назад", go)}<h1 tabindex="-1">${title}</h1>`;
    case "tabs":
      return (block.tabActions ?? ["Residents", "Buildings"]).map((name, index) =>
        `<button type="button"${action(name)} aria-pressed="${screen === (index === 0 ? "Residents" : "Buildings")}">${text[index]}</button>`).join("");
    case "section":
      return `<h2>${title}</h2><span class="settle-count">${subtitle}</span>`;
    case "summary":
      return title;
    case "population":
      return `<span class="settle-population-count"><strong>${title}</strong><small>${subtitle}</small><span>${description}</span></span>
        <span class="settle-population-stage"><strong>${stage}</strong><b>${value}</b></span>
        ${progress(value, "Население")}<small class="settle-population-hint">${hint}</small>`;
    case "request":
    case "resident":
      return `${portrait(block.icon!, block.type === "request" ? 44 : 40)}${row(title, subtitle, description, block.tone)}${icon("chevron-right")}`;
    case "building":
      return `<span class="settle-building-symbol">${icon(block.icon!)}</span>
        <span class="settle-row-copy"><strong>${title}</strong><small class="${warning.trim()}">${subtitle}</small></span>${icon("chevron-right")}`;
    case "profile": {
      const [name, role, status] = block.icon ? text : text.slice(1);
      const avatar = block.icon ? portrait(block.icon, 60) : buildingPortrait(title);
      return `${avatar}<div class="settle-profile-copy"><h2>${name}</h2><p>${role}</p><span class="settle-status${warning}">${status}</span></div>`;
    }
    case "roadmap":
      return text.filter((_, i) => i % 3 === 0).map((number, i) =>
        `<li class="settle-roadmap-step"${number === (block.activeStep ?? "02") ? ' aria-current="step"' : ""}><span>${number}</span>
          ${row(text[i * 3 + 1], text[i * 3 + 2])}</li>`).join("");
    case "next":
      return `<h2>${title}</h2><div class="settle-next-count"><small>${subtitle}</small><b>${description}</b></div>
        ${progress(description, subtitle)}<p>${stage}</p>${block.go ? button(value, block.go, "primary") : ""}`;
    case "info":
      return `<h2>${title}</h2><p${block.alert ? ' role="alert"' : ""}>${subtitle}</p>`;
    case "condition":
      return `<span>${title}</span><small class="${warning.trim()}">${subtitle}</small>`;
    case "notice":
      return `${icon(block.statusIcon ?? "check-circle")}${row(title, subtitle)}`;
    case "result":
      return `${icon("check-circle")}<h2>${title}</h2><p>${subtitle}</p>`;
    case "refusal":
      return `<small>${title}</small><h2>${subtitle}</h2><p>${description}</p>`;
    case "workers": {
      const count = Number(title.split("/")[0]);
      const limits = block.workerLimits ?? { remove: count > 0, add: count < 3 };
      return `<div>${iconButton("remove", "Убрать работника", ` data-workers="-1"${limits.remove ? "" : " disabled"}`)}
        <strong aria-live="polite">${title}</strong>
        ${iconButton("add", "Назначить работника", ` data-workers="1"${limits.add ? "" : " disabled"}`)}</div><small>${subtitle}</small>`;
    }
    case "resource":
      return `<div><strong>${title}</strong><small>${subtitle}</small></div>${progress(subtitle, title)}`;
    case "switch":
      return `${row(title, subtitle)}<span class="settle-switch-track" aria-hidden="true"></span>`;
    case "spacer": {
      if (!placementScreens.has(screen)) return "";
      const invalid = screen === "InvalidPlacement";
      return `<button type="button" class="settle-map-cell settle-map-cell--open${invalid ? "" : " is-selected"}"
        aria-label="Свободная травяная клетка" aria-pressed="${!invalid}" data-cell="open">${invalid ? "" : icon("check-circle")}</button>
        <button type="button" class="settle-map-cell settle-map-cell--occupied${invalid ? " is-selected" : ""}"
        aria-label="Занятая клетка" aria-pressed="${invalid}" data-cell="occupied">${invalid ? icon("close") : ""}</button>`;
    }
    case "action":
      return title;
  }
}

export function renderSettlementBlock(block: SettlementLayoutBlock, screen: SettlementScreen) {
  const { type } = block;
  const clickable = type === "action" || type === "switch" || (block.go && ["population", "request", "resident", "building", "condition"].includes(type));
  const tag = clickable ? "button" : type === "roadmap" ? "ol" : "div";
  const className = type === "action"
    ? `settle-action settle-action--${block.tone}`
    : `settle-${type}`;
  const attributes = clickable ? ` type="button"${action(block.go)}${block.disabled ? " disabled" : ""}` : "";
  const role = type === "switch" ? ` role="switch" aria-label="${escapeText(block.text![0])}" aria-checked="${block.checked ?? (screen === "HouseOn")}"` : "";
  const gap = block.gap ?? 0;
  const style = [
    gap ? `--gap:${gap}px` : "",
    block.height ? `--size:${block.height}px` : "",
    block.nightHeight ? `--night-size:${block.nightHeight}px` : "",
  ].filter(Boolean).join(";");
  return `<${tag} class="${className}"${attributes}${role}${style ? ` style="${style}"` : ""}>${blockContent(block, screen)}</${tag}>`;
}

interface SettlementLinks {
  onIsland: () => void;
  openShift: (id: ShiftId) => void;
}

export function mountSettlement(root: HTMLElement, links: SettlementLinks) {
  let screen: Exclude<SettlementScreen, "Refuse"> = "Residents";
  let placement: "Placement" | "PlaceWarehouse" | "Move" = "Placement";
  let applicant = "Марк";
  let houseOpen = true;
  let workers = 2;
  let stocks: Warehouse | undefined;
  let builtWarehouse = false;

  function resolve(go: typeof screen): typeof screen {
    if (go === "Workers2") return workers ? "Workers2" : "Workers0";
    if (go === "HouseOn") return houseOpen ? "HouseOn" : "HouseOff";
    if (go === "Warehouse") {
      const wood = stocks?.wood;
      return wood && wood.amount >= wood.limit ? "WarehouseFull" : "Warehouse";
    }
    return go;
  }

  function display(go: Exclude<SettlementScreen, "Refuse">, focus = "h1") {
    const sameScreen = screen === go;
    screen = go;
    const onMap = placementScreens.has(go);
    root.classList.toggle("settlement--map", onMap);
    root.dataset.screen = go;
    let resource = 0;
    const invalidBack = placement === "PlaceWarehouse" ? "WarehousePlan" : placement === "Move" ? "Workers2" : "HousePlan";
    const content = settlementScreens[go].map((block): string => {
      let view = block;
      if (go === "InvalidPlacement" && block.go === "HousePlan") view = { ...view, go: invalidBack };
      if (go === "InvalidPlacement" && block.go === "Placement") view = { ...view, go: placement };
      if (view.type === "resource" && stocks) {
        const id = resourceIds[resource++];
        const { amount, limit } = stocks[id];
        view = { ...view, text: [resourceNames[id], `${Number(amount)} / ${Number(limit)}`] };
      }
      if (go === "Buildings" && block.type === "building") {
        const wood = stocks?.wood;
        if (block.go === "Warehouse" && wood) view = {
          ...view, text: ["Склад", `Дерево ${Number(wood.amount)} / ${Number(wood.limit)} · ${wood.amount >= wood.limit ? "места нет" : "есть место"}`],
        };
        if (block.go === "Workers2" && workers !== 2) view = {
          ...view, text: ["Лесопилка", `${workers} из 3 работников · ${workers ? "идёт добыча" : "нужны работники"}`],
        };
        if (block.go === "HouseOn" && !houseOpen) view = {
          ...view, text: ["Дома · 2", "18 / 20 мест · заселение приостановлено"],
        };
      }
      if (go === "Workers2") {
        const count = `${workers} / 3`;
        if (block.type === "workers" && workers !== 2) view = { ...view, text: [count, `Свободно жителей: ${12 - workers}`] };
        if (block.type === "condition" && block.text?.[0] === "Работников в здании") view = { ...view, text: [block.text[0], count] };
      }
      if (go === "Refused" && applicant === "Ника" && block.type === "refusal") {
        view = { ...view, text: ["ЗАЯВКА НА ПЕРЕЕЗД", "Ника не приедет", "Заявка убрана из списка.\nНика может обратиться снова."] };
      }
      if (go === "Built" && builtWarehouse) {
        if (block.type === "notice") return "";
        if (block.type === "result") view = { ...view, text: ["Склад построен!", "Вместимость каждого ресурса выросла на 200. Потрачено 50 дерева и 30 камня."] };
      }
      return renderSettlementBlock(view, go);
    }).join("");
    const scroll = root.scrollTop;
    root.innerHTML = `<div class="settlement-screen">${content}</div>`;
    root.scrollTop = sameScreen ? scroll : 0;
    if (focus) (root.querySelector<HTMLElement>(focus) ?? root.querySelector("h1"))?.focus({ preventScroll: true });
  }

  function showDialog(kind: "Refuse" | "NoWorkers") {
    const refusal = kind === "Refuse";
    const name = applicant === "Марк" ? "Марку" : "Нике";
    const text = refusal
      ? `Заявка исчезнет из списка. ${applicant} может<br class="settle-sheet-break"> обратиться снова. Можно оставить заявку<br class="settle-sheet-break"> и вернуться к ней позже.`
      : "Без работников смена не начнётся. Назначь хотя бы одного жителя в лесопилку.";
    const title = refusal ? `Отказать ${name}?` : "Нужны работники";
    const dialog = document.createElement("dialog");
    dialog.className = refusal ? "settle-dialog settle-sheet" : "settle-dialog settle-worker-dialog";
    dialog.setAttribute("aria-labelledby", "settle-dialog-title");
    dialog.innerHTML = `${refusal ? '<div class="settle-sheet-handle" aria-hidden="true"></div>'
      : `<img width="50" height="48" src="${import.meta.env.BASE_URL}ui/penpot-match3/worker.png" alt="">`}
      <h2 id="settle-dialog-title">${title}</h2><p>${text}</p>
      <button type="button" class="settle-action settle-action--primary" data-dismiss autofocus>${refusal ? "Оставить заявку" : "Понятно"}</button>
      ${refusal ? button(`Отказать ${name}`, "Refused", "danger") : ""}`;
    dialog.addEventListener("click", (event) => {
      if ((event.target as Element).closest("[data-dismiss]")) dialog.close();
    });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    root.append(dialog);
    dialog.showModal();
  }

  function navigate(go: SettlementAction) {
    if (go === "game") return links.onIsland();
    if (go === "FarmGame" || go === "SawmillGame") {
      links.onIsland();
      return links.openShift(go === "FarmGame" ? "farm" : "sawmill");
    }
    if (go === "Refuse" || go === "NoWorkers") return showDialog(go);
    if (go === "Placement" || go === "PlaceWarehouse" || go === "Move") placement = go;
    if (go === "Built") builtWarehouse = placement === "PlaceWarehouse";
    if (go === "Archaeologist" || go === "Agronom") applicant = go === "Agronom" ? "Ника" : "Марк";
    display(resolve(go));
  }

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    const { cell, go, workers: workerChange } = button.dataset;
    if (cell) return display(cell === "occupied" ? "InvalidPlacement" : placement, `[data-cell="${cell}"]`);
    if (workerChange) {
      workers += Number(workerChange);
      const selector = `[data-workers="${workerChange}"]:enabled`;
      return display(workers ? "Workers2" : "Workers0", workers === 0 || workers === 3 ? ".settle-workers button:enabled" : selector);
    }
    if (!go) return;
    if (button.getAttribute("role") === "switch") {
      houseOpen = !houseOpen;
      return display(houseOpen ? "HouseOn" : "HouseOff", ".settle-switch");
    }
    button.closest("dialog")?.close();
    navigate(go as SettlementAction);
  });

  window.addEventListener("match3:warehouse", (event) => {
    stocks = (event as CustomEvent<Warehouse>).detail;
    if (root.hidden) return;
    if (screen === "Buildings") display(screen, "");
    if (screen === "Warehouse" || screen === "WarehouseFull") display(resolve("Warehouse"), "");
  });

  if (import.meta.env.DEV) {
    window.addEventListener("settlement:preview", (event) => {
      const target = (event as CustomEvent<SettlementScreen>).detail;
      if (target === "Refuse") {
        applicant = "Марк";
        display("Archaeologist");
        showDialog("Refuse");
      } else {
        workers = target === "Workers0" ? 0 : 2;
        stocks = undefined;
        builtWarehouse = false;
        display(target);
      }
    });
  }

  return { open: () => display("Residents") };
}
