import { escapeText as esc, islandApi, islandError } from "./island-api";
import type { Applicant, Resources, SettlementCommand, SettlementState } from "./island-api";
import { GameApiError } from "./game-api";
import type { Axial } from "./hex";
import { terrainNames, type Cell } from "./map-data";
import type { ShiftId } from "./match3";
import { movesLabel } from "./match3-copy";
import { placementIssue } from "./selection";
import { renderSettlementBlock, type SettlementLayoutBlock as Block } from "./settlement";
import { settlementScreens, type SettlementScreen } from "./settlement-screens";

export interface SettlementMap {
  cells: () => readonly Cell[];
  preview: (position?: Axial, status?: "ready" | "blocked") => void;
  refresh: () => Promise<boolean>;
}

interface Links {
  onIsland: () => void;
  openShift: (id: ShiftId, buildingId?: string) => void;
  map: SettlementMap;
}

type View = "residents" | "buildings" | "development" | "catalog" | "applicant" | "building" | "plan" | "placement" | "shiftDetails" | "result";
const stages = { camp: "Лагерь", village: "Деревня", settlement: "Посёлок", city: "Город", ecoCity: "Эко-город" };
const resources = { wood: "Дерево", food: "Еда", stone: "Камень", iron: "Железо" };
const resourceUnits = { wood: "дерева", food: "еды", stone: "камня", iron: "железа" };
const reasons: Record<string, string> = {
  technology_required: "Сначала изучи технологию",
  stage_required: "Нужна следующая ступень развития",
  residence_required: "Нужна свободная резиденция",
};
const people = {
  archaeologist: { portrait: "mark", role: "Археолог", dative: "Марку" },
  agronomist: { portrait: "nika", role: "Агроном", dative: "Нике" },
  architect: { portrait: "lina", role: "Архитектор", dative: "Лине" },
};
const buildings: Record<string, { icon: string; purpose: string }> = {
  townHall: { icon: "cottage", purpose: "Развитие острова" },
  home: { icon: "cottage", purpose: "Жильё для жителей" },
  residence: { icon: "cottage", purpose: "Жильё для особого жителя" },
  warehouse: { icon: "warehouse", purpose: "Хранение ресурсов" },
  lumbermill: { icon: "forest", purpose: "Добыча дерева" },
  farm: { icon: "grass", purpose: "Выращивание урожая" },
  quarry: { icon: "warehouse", purpose: "Добыча камня" },
  mine: { icon: "warehouse", purpose: "Добыча железа" },
  wind: { icon: "grass", purpose: "Энергия ветра" },
  solar: { icon: "grass", purpose: "Выработка энергии днём" },
  coal: { icon: "warehouse", purpose: "Выработка энергии из угля" },
  battery: { icon: "warehouse", purpose: "Хранение энергии" },
  hydro: { icon: "water-drop", purpose: "Энергия реки" },
  recycling: { icon: "forest", purpose: "Снижение загрязнения" },
  waterworks: { icon: "water-drop", purpose: "Водоснабжение домов" },
  park: { icon: "forest", purpose: "Отдых жителей" },
};
const buildingArt = (type: string) => buildings[type] ?? buildings.townHall;

function price(cost: Resources) {
  return Object.entries(cost).filter(([, amount]) => amount).map(([id, amount]) =>
    `${amount} ${resourceUnits[id as keyof Resources]}`).join(" · ");
}

function button(label: string, go: string, tone: Block["tone"] = "secondary", disabled = false, gap = 8): Block {
  return { type: "action", text: [label], go, tone, disabled, gap };
}

function condition(title: string, detail: string, warning = false, go?: string): Block {
  return { type: "condition", text: [title, detail], gap: 8, tone: warning ? "warning" : undefined, go };
}

function shiftLength(item: SettlementState["buildings"][number]) {
  const count = item.shiftMoves;
  if (!item.workers) return condition("Ходов за смену", "Нужны работники", true);
  return condition("Длина смены", count == null ? "Узнаешь перед стартом" : `${count} ${movesLabel(count)}`);
}

export function stageGoals(data: Pick<SettlementState, "metrics" | "nextPopulation" | "nextHappiness" | "nextPollution">) {
  const { metrics, nextPopulation, nextHappiness, nextPollution } = data;
  const missing: string[] = [];
  if (nextPopulation != null && metrics.population < nextPopulation) {
    const count = nextPopulation - metrics.population;
    const form = new Intl.PluralRules("ru").select(count);
    missing.push(`ещё ${count} ${form === "one" ? "житель" : form === "few" ? "жителя" : "жителей"}`);
  }
  if (nextHappiness != null && metrics.happiness < nextHappiness)
    missing.push(`счастье от ${nextHappiness}`);
  if (nextPollution != null && metrics.pollution > nextPollution)
    missing.push(`загрязнение до ${nextPollution}`);
  return missing;
}

function card(title: string, detail: string, height = 93): Block {
  return { type: "info", text: [title, detail], gap: 12, height, nightHeight: 76 };
}

function heading(title: string, back: string): Block {
  return { type: "detail", text: [title], go: back };
}

const spacer: Block = { type: "spacer" };

function notice(title: string, detail: string, statusIcon?: Block["statusIcon"]): Block {
  return { type: "notice", text: [title, detail], gap: 12, statusIcon };
}

export function mountLiveSettlement(root: HTMLElement, links: Links) {
  let view: View = "residents";
  let state: SettlementState | undefined;
  let chosen = "";
  let target: Axial | undefined;
  let moving = false;
  let busy = false;
  let error = "";
  let serverRejected = false;
  let result: { title: string; detail: string; refused?: boolean } | undefined;
  const building = () => state?.buildings.find(item => item.id === chosen);
  const applicant = () => state?.applicants.find(item => item.specialty === chosen);
  const plan = () => state?.catalog.find(item => item.buildingType === (moving ? building()?.buildingType : chosen));

  function cellAt(position: Axial | undefined) {
    return position && links.map.cells().find(cell => cell.q === position.q && cell.r === position.r);
  }

  function canConfirm() {
    const item = plan();
    const warehouse = state?.warehouse;
    if (!target || !item || !warehouse || serverRejected || placementIssue(cellAt(target), item.terrain)) return false;
    return moving || (!item.reason && Object.entries(item.cost).every(([id, amount]) =>
      warehouse[id as keyof Resources].amount >= amount));
  }

  function summary(item: SettlementState["buildings"][number]) {
    if (item.housing) return `${item.residents} / ${item.housing} мест · ${item.moveIn ? "заселение разрешено" : "заселение приостановлено"}`;
    if (item.maxWorkers) return `${item.workers} / ${item.maxWorkers} работников`;
    return `Участок ${item.position.q}, ${item.position.r}`;
  }

  function render(data: SettlementState): Block[] {
    const stageNames = Object.values(stages);
    const stage = stageNames.indexOf(stages[data.stage]);
    const population = data.metrics.population;
    const nextPopulation = data.nextPopulation ?? population;
    const nextStage = stageNames[stage + 1];
    const availableHousing = Math.max(0, data.housing - population);
    const goals = stageGoals(data);
    const stock = (id: keyof typeof resources) => `${data.warehouse[id].amount} / ${data.warehouse[id].limit}`;
    const summaryTitle: Block = { type: "heading", text: ["Поселение", stages[data.stage]] };
    const tabs: Block = { type: "tabs", text: ["Жители", "Постройки"], gap: 12, nightHeight: 41, tabActions: ["residents", "buildings"] };
    const applicantRow = (item: Applicant): Block => ({
      type: item.status === "accepted" ? "resident" : "request",
      text: [`${item.name} · ${people[item.specialty].role.toLowerCase()}`, item.benefit,
        item.status === "pending" ? item.reason ? reasons[item.reason] ?? "Пока недоступно" : "Можно пригласить" : ""],
      icon: people[item.specialty].portrait,
      gap: 8,
      tone: item.reason ? "warning" : undefined,
      go: "applicant:" + item.specialty,
    });

    switch (view) {
      case "residents": {
        const pending = data.applicants.filter(item => item.status === "pending");
        const accepted = data.applicants.filter(item => item.status === "accepted");
        return [
          summaryTitle, tabs,
          { type: "population", gap: 14, go: "development", text: [
            String(population), `/ ${data.housing} жителей`, `Свободно работников: ${data.freeWorkers}`,
            nextStage ? `${stages[data.stage]} → ${nextStage}` : stages[data.stage],
            `${population} / ${nextPopulation}`,
            nextStage ? `До следующей ступени: ${goals.join(", ")}` : "Достигнута последняя ступень",
          ] },
          { type: "section", text: ["Заявки", String(pending.length)], gap: 14 },
          ...(pending.length ? pending.map(applicantRow) : [{ ...card("Заявок пока нет", "Продолжай развивать остров."), gap: 8 }]),
          { type: "section", text: ["На острове", String(accepted.length)], gap: 14 },
          ...accepted.map(applicantRow),
        ];
      }
      case "development": {
        const roadmap = settlementScreens.Development.find(block => block.type === "roadmap")!.text!;
        const steps = stageNames.flatMap((name, index) => [
          roadmap[index * 3], name + (index < stage ? " · пройдено" : index === stage ? " · сейчас" : index === stage + 1 ? " · дальше" : ""),
          roadmap[index * 3 + 2],
        ]);
        return [heading("Развитие острова", "residents"),
          { type: "roadmap", text: steps, gap: 12, activeStep: steps[stage * 3] },
          nextStage ? { type: "next", text: [
            `Следующая ступень · ${nextStage}`, "Население", `${population} / ${nextPopulation}`,
            [
              data.nextHappiness != null && `Счастье от ${data.nextHappiness}, сейчас ${data.metrics.happiness}.`,
              data.nextPollution != null && `Загрязнение до ${data.nextPollution}, сейчас ${data.metrics.pollution}.`,
              population < nextPopulation && `Свободных мест в домах: ${availableHousing}.`,
            ].filter(Boolean).join(" "), "Построить дом",
          ], gap: 12, go: data.housing < nextPopulation ? "plan:home" : undefined } : card("Достигнута последняя ступень", `${population} жителей`),
        ];
      }
      case "buildings":
        return [
          summaryTitle, tabs, { type: "summary", text: [
            `Построек: ${data.buildings.length} · работников: ${data.buildings.reduce((total, item) => total + item.workers, 0)}`,
          ], gap: 14 },
          ...data.buildings.map((item, index): Block => ({
            type: "building", text: [item.name, summary(item)], icon: buildingArt(item.buildingType).icon,
            go: "building:" + item.id, gap: index === 0 ? 12 : 8,
          })),
          button("Построить здание", "catalog", "primary", false, 14),
        ];
      case "catalog":
        return [heading("Новое здание", "buildings"), notice("Выбери, что нужно острову", "Стоимость указана в материалах."),
          ...data.catalog.map((item): Block => ({
            type: "building", text: [item.name, item.reason ? reasons[item.reason] ?? "Пока недоступно" : price(item.cost)],
            icon: buildingArt(item.buildingType).icon, tone: item.reason ? "warning" : undefined,
            go: "plan:" + item.buildingType, gap: 8,
          })),
          card("Размещение можно отменить", "Материалы спишутся после подтверждения клетки.", 110),
          spacer, button("К постройкам", "buildings", "secondary", false, 10),
        ];
      case "applicant": {
        const item = applicant();
        if (!item) return [heading("Заявки", "residents")];
        const person = people[item.specialty];
        const status = item.status === "accepted" ? "Живёт на острове" : item.status === "refused" ? "Заявка отклонена"
          : item.reason ? reasons[item.reason] ?? "Приглашение недоступно" : "Можно пригласить";
        const unmet = item.reason === "residence_required";
        const requirements = {
          archaeologist: [
            condition("Поселение", stages[data.stage]),
            condition("Открытые участки острова", String(links.map.cells().filter(cell => cell.state === "visible").length)),
          ],
          agronomist: [condition("Ферм на острове", String(data.buildings.filter(building => building.buildingType === "farm").length))],
          architect: [condition("Построек на острове", String(data.buildings.length))],
        }[item.specialty];
        return [heading(item.status === "accepted" ? "Особый житель" : `Заявка · ${item.name}`, "residents"),
          { type: "profile", text: [item.name, person.role, status], gap: 12, icon: person.portrait, tone: item.reason ? "warning" : undefined },
          card("Польза для острова", item.benefit),
          ...requirements,
          condition("Жильё", item.specialty === "archaeologist" ? "Свой лагерь" : "Резиденция", unmet),
          ...(unmet ? [notice("Заявка останется здесь", "Можно вернуться к ней, когда будет жильё.")] : []),
          spacer,
          ...(item.status === "pending"
            ? [unmet ? button("Построить резиденцию", "plan:residence", "primary", false, 10) : button("Пригласить", "accept", "primary", !!item.reason, 10),
              button("Позже", "later"), button("Отказать", "refuse", "danger")]
            : [button("К жителям", "residents", "primary", false, 10), button("На остров", "island")]),
        ];
      }
      case "building": {
        const item = building();
        if (!item) return [heading("Постройка не найдена", "buildings")];
        if (item.buildingType === "warehouse") {
          const full = Object.values(data.warehouse).some(value => value.amount >= value.limit);
          return [heading(full ? "Склад заполнен" : item.name, "buildings"),
            full ? notice("На складе закончилось место", "Потрать запасы или построй ещё склад.")
              : card("Место для новых ресурсов есть", "Ещё один склад увеличит вместимость каждого ресурса."),
            ...(Object.keys(resources) as (keyof typeof resources)[]).map((id): Block => ({ type: "resource", text: [resources[id], stock(id)], gap: 8 })),
            spacer, button("Построить ещё склад", "plan:warehouse", "primary", false, 10),
            button("Все постройки", "buildings"), button("Перенести постройку", "move"),
          ];
        }
        const art = buildingArt(item.buildingType);
        const controls: Block[] = [
          heading(item.name, "buildings"),
          { type: "profile", text: [item.name, art.purpose, summary(item)], gap: 12 },
        ];
        if (item.housing) controls.push(
          { type: "switch", text: ["Принимать жителей", item.moveIn ? "Заселение разрешено" : "Заселение приостановлено"], gap: 12, checked: item.moveIn, go: "moveIn" },
          condition("Питание жителей", data.warehouse.food.amount ? "Еда есть" : "Еды нет"),
          condition("Водоснабжение", `${data.waterSupply} мест`),
          card("Заселение", "Нужны еда, свободное место и счастье от 45. С десяти жителей нужна и вода."),
        );
        if (item.maxWorkers) controls.push(
          { type: "workers", text: [`${item.workers} / ${item.maxWorkers}`, `Свободно работников: ${data.freeWorkers}`],
            gap: 12, workerLimits: { remove: item.workers > 0, add: item.workers < item.maxWorkers && data.freeWorkers > 0 } },
          condition("Работников в здании", `${item.workers} / ${item.maxWorkers}`),
        );
        if (item.shiftId) controls.push(
          shiftLength(item),
          item.workers ? card(art.purpose, "Добывай ресурсы для острова в рабочей смене.")
            : card("Нужны работники", "Назначь хотя бы одного жителя, чтобы открыть смену."),
        );
        if (item.buildingType === "farm") controls.push(condition("Запас еды", stock("food")));
        if (item.buildingType === "waterworks") controls.push(condition("Водоснабжение", `${data.waterSupply} мест`));
        return [...controls, spacer,
          ...(item.shiftId ? [button("Играть смену", "shiftDetails", item.workers ? "primary" : "quiet", false, 10)] : []),
          ...(item.housing ? [button("Построить ещё дом", "plan:home", "primary", false, 10)] : []),
          item.buildingType !== "townHall" ? button("Перенести постройку", "move") : button("К постройкам", "buildings"),
        ];
      }
      case "plan": {
        const item = plan();
        if (!item) return [heading("Постройка не найдена", "catalog")];
        const art = buildingArt(item.buildingType);
        const costs = Object.entries(item.cost).map(([key, amount]) => {
          const id = key as keyof typeof resources;
          return { id, amount, stored: data.warehouse[id].amount };
        });
        const affordable = costs.every(({ amount, stored }) => stored >= amount);
        const status = item.reason ? reasons[item.reason] ?? "Пока недоступно" : affordable ? "Материалов хватает" : "Не хватает материалов";
        return [heading(item.name, "catalog"),
          { type: "profile", text: [item.name, "Новая постройка", status], gap: 12, tone: item.reason || !affordable ? "warning" : undefined },
          card("Польза для острова", art.purpose),
          ...costs.map(({ id, amount, stored }) => condition(resources[id], `${amount} / ${stored}`, amount > stored)),
          ...(affordable ? [] : [notice("Не хватает материалов", "Пополнить запасы можно в рабочих сменах.", "lock")]),
          spacer, button("Выбрать место", "place", "primary", !!item.reason || !affordable, 10),
          button("Назад в каталог", "catalog"),
        ];
      }
      case "placement": {
        const item = plan();
        const back = (moving ? "building:" : "plan:") + chosen;
        const cell = cellAt(target);
        const terrain = item?.terrain ?? [];
        const issue = target ? placementIssue(cell, terrain) : undefined;
        const valid = canConfirm();
        const terrainLabel = terrain.map(type => terrainNames[type].toLowerCase()).join(", ");
        const details = {
          unexplored: "Сначала открой этот участок острова.",
          flooded: "Сначала осуши клетку.",
          occupied: "На этой клетке уже стоит постройка.",
          sapling: "На этой клетке растёт саженец.",
          terrain: `Здесь ${cell ? terrainNames[cell.type].toLowerCase() : "неподходящая местность"}. Подходят: ${terrainLabel}.`,
        };
        const hasCandidate = links.map.cells().some(cell => !placementIssue(cell, terrain));
        const help = !hasCandidate ? "Подходящих открытых участков пока нет."
          : moving ? "Нажми на свободную клетку на карте."
          : `Подходят свободные клетки. Местность: ${terrainLabel}.`;
        const title = moving ? "Перенос постройки" : chosen === "home" ? "Место для дома" : chosen === "warehouse" ? "Место для склада" : item?.name ?? "Размещение";
        return [heading(title, back),
          issue || serverRejected ? notice("Выбери другую клетку", issue ? details[issue] : "Сервер отклонил этот участок.", "close")
            : moving ? notice("Перенос бесплатный", "Работники и ресурсы сохранятся.")
            : notice(chosen === "home" ? "Выбери травяную клетку" : "Выбери место на острове", "До подтверждения ресурсы не списываются."),
          spacer,
          { ...card(error ? "Действие не выполнено" : issue || serverRejected ? "Здесь построить нельзя" : valid ? "Место подходит" : "Выбор места",
            error || (issue ? details[issue] : valid && !moving && item ? `После подтверждения: ${price(item.cost)}.` : help)),
            nightHeight: 93, alert: !!error, gap: 12 },
          button(moving ? "Перенести сюда" : "Построить здесь", "confirm", "primary", !valid || busy, 10), button("Отменить", back),
        ];
      }
      case "shiftDetails": {
        const item = building();
        if (!item?.shiftId) return [heading("Рабочая смена", "buildings")];
        const art = buildingArt(item.buildingType);
        const back = "building:" + item.id;
        return [heading("Рабочая смена", back),
          { type: "profile", text: [item.name, "Вход в «3 в ряд»", summary(item)], gap: 12 },
          shiftLength(item),
          card(art.purpose, "Собирай ресурсы в «3 в ряд». Добыча останется у тебя, даже если цель смены не выполнена.", 110),
          spacer, button("Начать смену", "shift", "primary", false, 10), button("Назад к постройке", back),
        ];
      }
      case "result":
        return [heading("Готово", "buildings"),
          result?.refused ? { type: "refusal", text: ["ЗАЯВКА НА ПЕРЕЕЗД", result.title, result.detail], gap: 24 }
            : { type: "result", text: [result?.title ?? "Готово", result?.detail ?? ""], height: 157, gap: 24 },
          spacer, button("К постройкам", "buildings", "primary", false, 10), button("К жителям", "residents"),
        ];
    }
  }

  function display() {
    const placing = !root.hidden && view === "placement";
    document.body.classList.toggle("settlement-live-placement", placing);
    if (placing) links.map.preview(target, target && canConfirm() ? "ready" : "blocked");
    const screen: SettlementScreen = view === "residents" ? "Residents" : "Buildings";
    root.dataset.screen = screen;
    const blocks: Block[] = state ? render(state) : [{ type: "heading", text: ["Поселение"] },
      ...(busy ? [] : [button("Повторить", "refresh")])];
    root.innerHTML = `<div class="settlement-screen settle-live">${
      blocks.map(block => renderSettlementBlock(block, screen)).join("")
    }${!state && busy ? '<p role="status">Загружаем поселение…</p>' : ""
    }${error && view !== "placement" ? `<p role="alert" class="settle-live-error">${esc(error)}</p>` : ""}</div>`;
    root.setAttribute("aria-busy", String(busy));
    if (busy) root.querySelectorAll("button").forEach(button => { button.disabled = true; });
  }

  async function submit(command: SettlementCommand, current: SettlementState) {
    const costBefore = plan()?.cost;
    try {
      return await islandApi.settlementAction(current.serverSavedAt, command);
    } catch (failure) {
      if (!(failure instanceof GameApiError) || failure.code !== "stale_world" ||
          (command.type !== "build" && command.type !== "move")) throw failure;
      const refreshed = await links.map.refresh();
      state = await islandApi.settlement();
      const costNow = plan()?.cost;
      const sameCost = (Object.keys(resourceUnits) as (keyof Resources)[]).every(id =>
        (costBefore?.[id] ?? 0) === (costNow?.[id] ?? 0));
      // При изменении сметы показываем новую стоимость и ждём подтверждения.
      if (!refreshed || root.hidden || view !== "placement" || !canConfirm() ||
          (command.type === "build" && !sameCost)) throw failure;
      return islandApi.settlementAction(state.serverSavedAt, command);
    }
  }

  async function request(command?: SettlementCommand) {
    if (busy) return;
    busy = true;
    error = "";
    display();
    try {
      const planned = plan();
      const currentBuilding = building();
      const person = applicant();
      state = command && state ? await submit(command, state) : await islandApi.settlement();
      window.dispatchEvent(new CustomEvent("island:economy", { detail: state }));
      if (command?.type === "build" || command?.type === "move") {
        links.map.preview();
        window.dispatchEvent(new CustomEvent("island:world-changed", { detail: command.position }));
        result = command.type === "build"
          ? { title: "Постройка готова", detail: `${planned?.name ?? "Новое здание"} теперь на карте острова.` }
          : { title: "Постройка перенесена", detail: `${currentBuilding?.name ?? "Здание"} на новом участке. Работники и ресурсы сохранились.` };
        view = "result";
      }
      if (command?.type === "decide") {
        if (command.decision === "later") view = "residents";
        if (person && command.decision !== "later") {
          result = command.decision === "refuse"
            ? { title: `${person.name} не приедет`, detail: "Заявка убрана из списка. Житель может обратиться снова.", refused: true }
            : { title: `${person.name} теперь на острове`, detail: person.benefit };
          view = "result";
        }
      }
    } catch (failure) {
      error = islandError(failure);
      if (view === "placement" && failure instanceof GameApiError && failure.code === "invalid_placement") {
        serverRejected = true;
        await links.map.refresh();
      }
      if (command && failure instanceof GameApiError && failure.status === 409) {
        try { state = await islandApi.settlement(); } catch { /* Сохраняем сообщение о конфликте. */ }
      }
    } finally {
      busy = false;
      display();
      if (command) {
        const selector = command.type === "workers" ? "[data-workers]:enabled" : command.type === "moveIn" ? "[role=switch]" : "h1";
        root.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      }
    }
  }

  function choose(position?: Axial) {
    if (busy || root.hidden || view !== "placement") return;
    target = position;
    serverRejected = false;
    error = "";
    display();
  }

  window.addEventListener("settlement:cell", event => choose((event as CustomEvent<Axial | undefined>).detail));
  window.addEventListener("settlement:map-updated", () => {
    if (!root.hidden && view === "placement" && !busy) display();
  });

  root.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("[data-go], [data-workers]");
    if (!button || button.disabled || busy) return;
    const action = button.dataset.go ?? "workers:" + button.dataset.workers;
    const [command, value] = action.split(":");
    const item = building();
    const person = applicant();
    error = "";
    if (command === "refresh") return void request();
    if (command === "island") return links.onIsland();
    if (command === "workers" && item) return void request({ type: "workers", buildingId: item.id, count: item.workers + Number(value) });
    if (command === "moveIn" && item) return void request({ type: "moveIn", buildingId: item.id, enabled: !item.moveIn });
    if (command === "shift" && item?.shiftId) return links.openShift(item.shiftId, item.id);
    if (command === "shiftDetails" && item?.shiftId) {
      if (!item.workers) {
        const dialog = document.createElement("dialog");
        dialog.className = "settle-dialog settle-worker-dialog";
        dialog.setAttribute("aria-labelledby", "settle-worker-title");
        dialog.innerHTML = `<img width="50" height="48" src="${import.meta.env.BASE_URL}ui/penpot-match3/worker.png" alt="">
          <h2 id="settle-worker-title">Нужны работники</h2>
          <p>Назначь хотя бы одного жителя, чтобы открыть смену.</p>
          <form method="dialog"><button class="settle-action settle-action--primary" autofocus>Понятно</button></form>`;
        root.append(dialog);
        dialog.addEventListener("close", () => dialog.remove(), { once: true });
        return dialog.showModal();
      }
      view = "shiftDetails";
      root.scrollTop = 0;
      display();
      return root.querySelector("h1")?.focus({ preventScroll: true });
    }
    if ((command === "accept" || command === "later") && person) return void request({ type: "decide", specialty: person.specialty, decision: command });
    if (command === "refuse" && person) {
      const dialog = document.createElement("dialog");
      const recipient = people[person.specialty].dative;
      dialog.className = "settle-dialog settle-sheet";
      dialog.setAttribute("aria-labelledby", "settle-live-refuse-title");
      dialog.innerHTML = `<div class="settle-sheet-handle" aria-hidden="true"></div>
        <h2 id="settle-live-refuse-title">Отказать ${recipient}?</h2>
        <p>Заявка исчезнет из списка. ${esc(person.name)} может обратиться снова. Можно оставить заявку и вернуться к ней позже.</p>
        <form method="dialog">
          <button value="cancel" class="settle-action settle-action--primary" autofocus>Оставить заявку</button>
          <button value="refuse" class="settle-action settle-action--danger">Отказать ${recipient}</button>
        </form>`;
      root.append(dialog);
      dialog.addEventListener("close", () => {
        const confirmed = dialog.returnValue === "refuse";
        dialog.remove();
        if (confirmed) void request({ type: "decide", specialty: person.specialty, decision: "refuse" });
      }, { once: true });
      return dialog.showModal();
    }
    if (command === "confirm") {
      if (target && canConfirm()) void request(moving
        ? { type: "move", buildingId: chosen, position: target }
        : { type: "build", buildingType: chosen, position: target });
      return;
    }
    if (command === "move" || command === "place") {
      moving = command === "move";
      view = "placement";
      target = undefined;
      serverRejected = false;
    } else {
      chosen = value ?? "";
      view = command as View;
      moving = false;
      links.map.preview();
    }
    root.scrollTop = 0;
    display();
    root.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  });

  return {
    open() { view = "residents"; links.map.preview(); root.scrollTop = 0; void request(); },
    close() { document.body.classList.remove("settlement-live-placement"); links.map.preview(); },
  };
}
