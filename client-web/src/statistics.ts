import { demoSections, escapeText, islandApi, islandError, type Metrics, type Observation, type StatisticsState } from "./island-api";
import { eventDays, firstDayEvent, metricIds, metrics, metricValue, overviewCopy, rankedIslands, type HistoryMode, type MetricId } from "./statistics-data";
import { renderStatisticsPlot } from "./statistics-chart";
import { syncBrowserTheme } from "./theme";
import type { RatingEntry, RatingPage } from "./island-api";
import { guestMap } from "./guest-map";
import { islandPreview, previewLeaders } from "./island-preview";
import { renderCells } from "./world-api";
import type { Cell } from "./map-data";

type Section = "game" | "technology" | "settlement";
type Screen = "overview" | "metric" | "rating" | "island" | "visit" | "visit-west";
type Action = "back" | "rating" | "island" | "visit" | "visit-west" | "help";

const artRoot = `${import.meta.env.BASE_URL}ui/penpot-statistics`;
const days = [1, 2, 3, 4, 5, 6, 7];
const featuredIsland = rankedIslands[0].name;
const graphHelpTitle = "События помогают понять изменения";
const graphHelp = "Жёлтые точки под днями отмечают важные события. Выбери такой день, чтобы прочитать, что произошло.";

function themedArt(name: string, className: string) {
  return ["day", "night"].map(theme => `<img class="${className} statistics-art--${theme}" src="${artRoot}/${name}-${theme}.svg" alt="">`).join("");
}

function actionButton(copy: string, action: Action, className: string, label?: string) {
  return `<button type="button" class="${className}" data-stat-action="${action}"${label ? ` aria-label="${label}"` : ""}>${copy}</button>`;
}

function title(copy: string) {
  return `<h1 id="statistics-title" tabindex="-1">${copy}</h1>`;
}

function titleDetail(copy: string, help = false) {
  return `<header class="statistics-detail-header">
      ${actionButton("", "back", "statistics-back", "Назад")}
      ${title(copy)}
      ${help ? actionButton("", "help", "statistics-info", "Справка по показателю") : ""}
    </header>`;
}

function period(mode: HistoryMode, dayRange?: string) {
  const [label, range] = overviewCopy[mode];
  return `<div class="statistics-period"><strong>${label}</strong><small>${dayRange ?? range}</small></div>`;
}

interface MetricCardData {
  value: string;
  change: string;
  summary: string;
  plot: string;
}

function overviewCard(id: MetricId, mode: HistoryMode, live?: MetricCardData) {
  const metric = metrics[id];
  if (mode === "empty") return `<section class="statistics-empty-card">
    <h2>${metric.title}</h2><strong>—</strong><p>${metric.legend ?? "Выработка и потребление энергии"}</p>
  </section>`;
  const first = mode === "first-day";
  return `<button type="button" class="statistics-metric statistics-metric--${id}" data-stat-metric="${id}">
    <span class="statistics-card-title"><strong>${metric.title}</strong><small aria-hidden="true">Подробнее</small></span>
    <span class="statistics-card-value"><strong>${live?.value ?? metricValue(id, first ? 1 : 7)}</strong>
      <small${first ? "" : ' class="statistics-delta"'}>${live?.change ?? (first ? "Первое измерение" : metric.delta)}</small></span>
    <span class="statistics-mini">${live?.plot ?? themedArt(`mini-${first ? "first" : "week"}-${id}`, "statistics-mini-art")}</span>
    <span class="statistics-card-copy">${live?.summary ?? (first ? "Сегодня начало истории острова." : metric.summary)}</span>
  </button>`;
}

function overviewHeading() {
  return `<header class="statistics-heading"><div>${title("Статистика")}
    ${actionButton("", "help", "statistics-info", "Справка по статистике")}</div></header>
    ${actionButton(`<span class="statistics-map-copy"><b>Карта островов</b>Рейтинг и визиты к игрокам</span>
      <span class="statistics-islands" aria-hidden="true"></span><span class="statistics-map-arrow" aria-hidden="true">›</span>`,
      "rating", "statistics-rating", "Карта островов — рейтинг и визиты к игрокам")}`;
}

function emptyOverview() {
  return `<div class="statistics-empty">
    <p>История появится в конце первого игрового дня.</p>
    <button type="button" class="statistics-primary" data-stat-section="game">Вернуться на остров</button>
  </div>`;
}

function overview(mode: HistoryMode) {
  const notice = mode === "first-day"
    ? actionButton("Первый день — история острова начинается.", "help", "statistics-notice")
    : mode === "week" ? '<button type="button" class="statistics-notice statistics-notice--alert" data-stat-metric="pollution">Загрязнение растёт · Посмотреть причину</button>' : "";
  return `${overviewHeading()}${period(mode)}${notice}
    <div class="statistics-metrics">${metricIds.map(id => overviewCard(id, mode)).join("")}</div>${mode === "empty" ? emptyOverview() : ""}`;
}

function graph(id: MetricId, axis = metrics[id].axis, plot = "") {
  const { legend } = metrics[id];
  const lineLegend = `<span>${themedArt("legend-production", "statistics-legend-art")}Выработка</span>
    <span>${themedArt("legend-use", "statistics-legend-art")}Потребление</span>`;
  return `<figure class="statistics-graph statistics-graph--${id}" aria-label="График. ${metrics[id].title}">
    <figcaption class="statistics-legend">${legend ?? lineLegend}</figcaption>
    <div class="statistics-plot-area"><ol aria-hidden="true">${axis.map(value => `<li>${value}</li>`).join("")}</ol>
      <div class="statistics-plot" aria-hidden="true">${plot}</div>
    </div></figure>`;
}

function metricDetail(id: MetricId, day: number, mode: HistoryMode) {
  const metric = metrics[id];
  const first = mode === "first-day";
  const [event, eventCopy] = first ? firstDayEvent : eventDays[day] ?? ["Замеры сохранены", "Значимых событий не было."];
  const insight = first ? "Это первое измерение. Завтра можно будет сравнить значения."
    : id === "energy" && day === 4 ? "Станция удвоила выработку: с 12 до 24 ед. в день."
    : day === 7 ? metric.insight : "Сравни значения соседних дней на графике.";
  return `${titleDetail(metric.title, true)}${period(mode)}
    <div class="statistics-selected"><strong>${metricValue(id, day)}</strong><span>День ${day}</span></div>
    ${graph(id)}
    <div class="statistics-days" role="group" aria-label="Игровой день">${days.map(number => {
      const marked = !first && eventDays[number];
      return `<button type="button" data-stat-day="${number}" aria-label="День ${number}${marked ? ", важное событие" : ""}"
        aria-pressed="${number === day}"${first && number > 1 ? " disabled" : ""}${marked ? " data-has-event" : ""}>${number}</button>`;
    }).join("")}</div>
    <section class="statistics-event"><h2>День ${day} · ${event}</h2><p>${eventCopy}</p></section>
    <section class="statistics-insight"><h2>${first ? "История только начинается" : "Что это значит"}</h2>
      <p>${insight}</p><button type="button" data-stat-section="${metric.destination}">${metric.action}</button></section>`;
}

function ranking(board?: RatingPage) {
  const own = board?.own;
  const entries = board?.entries ?? rankedIslands;
  const hint = !entries.length ? "На этой странице пока нет островов."
    : board?.total === 1 ? "Пока здесь только твой остров." : "Выбери остров, чтобы отправиться в гости.";
  const pagination = board && board.pages > 1 ? `<nav class="rating-pages" aria-label="Страницы рейтинга">
    <button type="button" aria-label="Предыдущая страница" data-page="${board.page - 1}" ${board.page === 1 ? "disabled" : ""}><span aria-hidden="true">‹</span></button>
    <span aria-label="Страница ${board.page} из ${board.pages}">${board.page} / ${board.pages}</span>
    <button type="button" aria-label="Следующая страница" data-page="${board.page + 1}" ${board.page >= board.pages ? "disabled" : ""}><span aria-hidden="true">›</span></button></nav>` : "";
  return `<div class="statistics-screen statistics-screen--rating">
    ${titleDetail("Рейтинг островов")}
    <p>${hint}</p>
    <ol class="statistics-archipelago" aria-label="Острова в рейтинге" role="list">
      ${entries.map((item, index) => {
        const live = "id" in item;
        const mine = live && item.id === own?.id;
        const rank = live ? item.rank : index + 1;
        const name = escapeText(item.name);
        const player = mine ? "Ты" : escapeText(item.player);
        const detail = live ? `${item.score} очк.` : `${item.residents} жит.`;
        const content = `${themedArt(`island-${index % rankedIslands.length + 1}`, "statistics-island-art")}
          <span class="statistics-island-tag"><strong>${rank}</strong><span>
            <b>${name}</b>
            <small><span>${player}</span><span>· ${detail}</span></small>
          </span></span>`;
        if (live) return `<li><button class="statistics-island-link" type="button"
          aria-label="${rank}. ${name}, ${mine ? "твой остров" : player}, ${item.score} очк."
          ${mine ? 'data-stat-section="game"' : `data-island-index="${index}"`}>${content}</button></li>`;
        return `<li>${index === 0 ? actionButton(content, "island", "statistics-island-link") : content}</li>`;
      }).join("")}
    </ol>
    ${pagination}
    <section class="statistics-rank" aria-labelledby="statistics-rank-title">
      <header class="statistics-rank-heading"><h2 id="statistics-rank-title">Твоя позиция</h2>
        ${board ? '<button type="button" class="statistics-info rating-info" aria-label="Как начисляют очки" data-rating-info></button>' : ""}</header>
      <div class="statistics-rank-card"><strong>${own?.rank ?? 24}</strong>
      <span><b>${own ? escapeText(own.name) : "Твой остров"}</b><small>Игровой день ${own?.day ?? 7}</small></span>
      <b class="statistics-rank-score">${own ? own.score + " очк." : "18"}</b></div>
    </section>
  </div>`;
}

function island(item?: RatingEntry) {
  return `${titleDetail(escapeText(item?.name ?? featuredIsland))}
    <p class="statistics-island-owner">Остров игрока ${escapeText(item?.player ?? "Лис")} · ${item?.rank ?? 1}-е место</p>
    <figure class="statistics-island-map">${item ? "" : `<img src="${artRoot}/island-map.png" width="1170" height="2532" alt="Карта Фонарного мыса">`}</figure>
    ${actionButton("Посетить остров", "visit", "statistics-primary statistics-visit-action")}
    <section class="statistics-island-metrics"><h2>Показатели острова</h2>
      <dl>${[["Жители", item?.population ?? 64, "population"], ["Счастье", (item?.happiness ?? 92) + " / 100", "happiness"], ["Постройки", item?.buildings ?? 22, "buildings"]].map(([label, value, art]) =>
        `<div><dt>${label}${themedArt(`island-metric-${art}`, "statistics-island-metric-icon")}</dt><dd>${value}</dd></div>`).join("")}</dl></section>`;
}

function visit(west: boolean, item?: RatingEntry) {
  return `<div class="statistics-guest" data-coast="${west ? "west" : "settlement"}">
    ${item ? '<div class="guest-viewport"></div>' : `<img class="statistics-guest-map" src="${artRoot}/island-map.png" width="1170" height="2532"
      alt="${west ? "Западный берег Фонарного мыса" : "Поселение Фонарного мыса"}">`}
    <div class="statistics-guest-heading">${titleDetail(escapeText(item?.name ?? featuredIsland))}<p>Гостевой визит</p></div>
    <div class="statistics-guest-tabs" role="group" aria-label="Участки острова">
      <button type="button" aria-pressed="${!west}" data-stat-action="visit">Поселение</button>
      <button type="button" aria-pressed="${west}" data-stat-action="visit-west">Западный берег</button>
    </div></div>`;
}

function helpDialog(root: HTMLElement, id?: MetricId) {
  const metric = id ? metrics[id] : undefined;
  const energy = id === "energy";
  const dialog = document.createElement("dialog");
  dialog.className = `statistics-help${!id || energy ? " statistics-help--long" : ""}`;
  dialog.setAttribute("aria-labelledby", "statistics-help-title");
  dialog.innerHTML = `<h2 id="statistics-help-title">${metric?.title ?? "Как читать статистику"}</h2>
    <p class="statistics-help-definition">${metric?.definition ?? "Графики показывают последние 7 игровых дней. Выбери показатель, затем день — под графиком появятся значение и событие."}</p>
    <div><h3>${energy ? "Две линии, два значения" : graphHelpTitle}</h3>
      <p>${energy ? "Слева — выработка, справа — потребление. Выработка показана сплошной линией, потребление — пунктиром." : graphHelp}</p></div>
    <p class="statistics-help-scale">${metric?.scale ?? "Будущие дни недоступны. Прочерк означает, что измерений ещё нет."}</p>
    <form method="dialog"><button type="submit" class="statistics-primary" autofocus>Понятно</button></form>`;
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  root.append(dialog);
  dialog.showModal();
}

export function mountStatistics(root: HTMLElement, openSection: (section: Section) => void, ownCells: () => readonly Cell[]) {
  if (!demoSections()) return mountLiveStatistics(root, openSection, ownCells);
  const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get("stats-preview") : null;
  let mode: HistoryMode = preview === "first-day" || preview === "empty" ? preview : "week";
  let screen: Screen = "overview";
  let selectedMetric: MetricId = "population";
  let selectedDay = 7;
  const notification = document.querySelector<HTMLElement>(".statistics-notification")!;

  function showNotification(visible: boolean) {
    notification.hidden = !visible;
  }

  function display(next: Screen, focus = "#statistics-title", preserveScroll = false) {
    const scroll = root.scrollTop;
    screen = next;
    root.dataset.view = screen;
    const isGuest = screen === "visit" || screen === "visit-west";
    if (isGuest) {
      root.innerHTML = visit(screen === "visit-west");
    } else if (screen === "rating") {
      root.innerHTML = ranking();
    } else {
      const contents = screen === "metric" ? metricDetail(selectedMetric, selectedDay, mode)
        : screen === "island" ? island() : overview(mode);
      root.innerHTML = `<div class="statistics-screen">${contents}</div>`;
      const slot = root.querySelector(".statistics-islands");
      if (slot) slot.innerHTML = [1, 2].map(rank =>
        `<span data-rank="${rank}">${themedArt("island-" + rank, "statistics-preview-art")}</span>`).join("");
      const plot = root.querySelector<HTMLElement>(".statistics-plot");
      if (plot) void renderStatisticsPlot(plot, selectedMetric, selectedDay, mode === "first-day");
    }
    root.scrollTop = preserveScroll ? scroll : 0;
    if (focus) root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    syncBrowserTheme();
  }

  function back() {
    if (screen === "visit" || screen === "visit-west") return display("island");
    if (screen === "island") return display("rating");
    display("overview", screen === "metric" ? `.statistics-metric[data-stat-metric="${selectedMetric}"]` : ".statistics-rating");
  }

  root.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button || button.disabled) return;
    const { statAction, statSection, statMetric, statDay } = button.dataset;
    if (statSection) return openSection(statSection as Section);
    if (statMetric) {
      selectedMetric = statMetric as MetricId;
      selectedDay = mode === "first-day" ? 1 : 7;
      return display("metric");
    }
    if (statDay) {
      selectedDay = Number(statDay);
      return display("metric", `[data-stat-day="${selectedDay}"]`, true);
    }
    if (statAction === "help" && !root.querySelector("dialog[open]")) return helpDialog(root, screen === "metric" ? selectedMetric : undefined);
    if (statAction === "back") return back();
    if (statAction === "rating" || statAction === "island") return display(statAction);
    if ((statAction === "visit" || statAction === "visit-west") && screen !== statAction) {
      return display(statAction, screen === "island" ? "#statistics-title" : `[data-stat-action="${statAction}"]`);
    }
  });

  if (import.meta.env.DEV) {
    root.addEventListener("statistics:preview", event => {
      const fixture = (event as CustomEvent<{
        screen: Screen; metric?: MetricId; day?: number; mode?: HistoryMode; help?: boolean; alert?: boolean;
      }>).detail;
      mode = fixture.mode ?? "week";
      selectedMetric = fixture.metric ?? "population";
      selectedDay = fixture.day ?? (mode === "first-day" ? 1 : 7);
      showNotification(!!fixture.alert);
      display(fixture.screen, "");
      if (fixture.help) helpDialog(root, fixture.metric);
    });
  }

  showNotification(preview === "alert");
  return { open() { showNotification(false); display("overview"); }, close() {} };
}

function valueOf(metric: MetricId, values: Metrics) {
  return metric === "energy" ? values.energyProduced : values[metric];
}

function liveValue(metric: MetricId, values: Metrics) {
  if (metric === "population") return `${values.population} жит.`;
  if (metric === "energy") return values.energyProduced + " / " + values.energyUsed + " ед.";
  return values[metric] + " / 100";
}

function scaleMaximum(metric: MetricId, days: Observation[]) {
  if (metric === "pollution" || metric === "happiness") return 100;
  const maximum = Math.max(2, ...days.map(item =>
    Math.max(valueOf(metric, item.metrics), metric === "energy" ? item.metrics.energyUsed : 0)));
  return Math.ceil(maximum / 2) * 2;
}

function livePlot(metric: MetricId, days: Observation[], day: number, compact: boolean) {
  const energy = metric === "energy";
  const max = scaleMaximum(metric, days);
  const height = compact ? 22 : 148;
  const interval = Math.max(1, (days.at(-1)?.day ?? 1) - (days[0]?.day ?? 1));
  const x = (item: Observation) => days.length <= 1 ? 80 : 8 + (item.day - days[0].day) / interval * 144;
  const y = (value: number) => height - 4 - value / max * (height - 8);
  const line = (value: (m: Metrics) => number, dashed = false) =>
    '<polyline fill="none" stroke="' + (dashed ? "var(--statistics-warning)" : "currentColor") + '"' +
    (dashed ? ' stroke-dasharray="3 3"' : "") + ' stroke-width="2" vector-effect="non-scaling-stroke" points="' +
    days.map(item => x(item) + "," + y(value(item.metrics))).join(" ") + '"/>';
  const values = days.map(item => '<circle cx="' + x(item) + '" cy="' + y(valueOf(metric, item.metrics)) +
    '" r="' + (day === item.day && !compact ? 3 : 1.6) + '" fill="currentColor" vector-effect="non-scaling-stroke"/>').join("");
  const grid = compact ? "" : [0, max / 2, max].map(value =>
    `<path d="M0 ${y(value)}H160" stroke="var(--subtle)" vector-effect="non-scaling-stroke"/>`).join("");
  return '<svg viewBox="0 0 160 ' + height + '" width="100%" height="' + height +
    '" preserveAspectRatio="none" aria-hidden="true">' + grid + line(m => valueOf(metric, m)) +
    (energy ? line(m => m.energyUsed, true) : "") + values + "</svg>";
}

function mountLiveStatistics(root: HTMLElement, openSection: (section: Section) => void, ownCells: () => readonly Cell[]) {
  // Повторно используем запросы карточки при переходе в рейтинг и в гости.
  let firstPage: Promise<RatingPage> | undefined;
  let expires = 0;
  const previews = new Map<string, ReturnType<typeof islandApi.visit>>();
  function rating(page: number) {
    if (page !== 1) return islandApi.rating(page);
    if (!firstPage || Date.now() >= expires) {
      expires = Date.now() + 60_000;
      previews.clear();
      firstPage = islandApi.rating(1).catch(error => {
        firstPage = undefined;
        throw error;
      });
    }
    return firstPage;
  }

  async function leaderCells(id: string, ownId: string) {
    if (id === ownId) return ownCells();
    if (!previews.has(id)) previews.set(id, islandApi.visit(id).catch(error => {
      previews.delete(id);
      throw error;
    }));
    return renderCells(await previews.get(id)!);
  }

  async function showLeaders(slot: HTMLElement) {
    const { entries, own } = await rating(1);
    if (!slot.isConnected || root.hidden) return;
    const leaders = previewLeaders(entries);
    const summary = leaders.map(({ rank, score }) => `${rank}-е место — ${score} очк.`).join(", ");
    if (summary) slot.closest("button")?.setAttribute("aria-description", summary);
    await Promise.allSettled(leaders.map(async ({ id, rank, score }) => {
      const card = document.createElement("span");
      card.dataset.rank = String(rank);
      const points = document.createElement("span");
      points.className = "statistics-preview-score";
      points.textContent = `${score} очк.`;
      card.append(points);
      slot.append(card);
      const cells = await leaderCells(id, own.id);
      if (!card.isConnected || root.hidden) return;
      const island = islandPreview(cells);
      if (island) card.prepend(island);
    }));
  }
  let state: StatisticsState | undefined;
  let board: RatingPage | undefined;
  let target: RatingEntry | undefined;
  let map: Awaited<ReturnType<typeof guestMap>> | undefined;
  let socialView: "rating" | "island" | "visit" | "visit-west" | undefined;
  let revision = 0;
  let selected: MetricId | undefined;
  let day = 1;
  let busy = false;
  let error = "";
  const notification = document.querySelector<HTMLElement>(".statistics-notification")!;
  function showBadge(unread: boolean) {
    notification.hidden = !unread;
  }
  function contents() {
    if (!state) return '<header class="statistics-heading">' + title("Статистика") + "</header>" +
      (busy ? '<p role="status">Загружаем историю…</p>' : actionButton("Повторить", "back", "statistics-primary"));
    const days = state.days;
    const latest = days.at(-1);
    const mode: HistoryMode = days.length === 0 ? "empty" : latest?.day === 1 ? "first-day" : "week";
    const time = period(mode, mode === "week" && latest ? `Дни ${days[0].day}–${latest.day}` : undefined);
    const record = selected && days.find(item => item.day === day);
    if (selected && record) {
      const metric = metrics[selected];
      const max = scaleMaximum(selected, days);
      const insight = mode === "first-day" ? "Это первое измерение. Сравнение появится после следующего игрового дня."
        : selected === "energy" ? "Сравни выработку и потребление. Если потребление выше, острову не хватает энергии."
        : "Выбери соседний день на графике, чтобы сравнить значения.";
      return titleDetail(metric.title, true) + time +
        '<div class="statistics-selected"><strong>' + liveValue(selected, record.metrics) + "</strong><span>День " + record.day + "</span></div>" +
        graph(selected, [max, max / 2, 0], livePlot(selected, days, record.day, false)) +
        '<div class="statistics-days" role="group" aria-label="Игровой день">' +
        Array.from({ length: 7 }, (_, index) => {
          const number = (latest!.day < 7 ? 1 : latest!.day - 6) + index;
          const observation = days.find(item => item.day === number);
          return `<button type="button" data-stat-day="${number}" aria-pressed="${number === record.day}"
            aria-label="День ${number}${observation?.event ? ", важное событие" : ""}"
            ${observation ? "" : " disabled"}${observation?.event ? " data-has-event" : ""}>${number}</button>`;
        }).join("") + "</div>" +
        '<section class="statistics-event"><h2>День ' + record.day + '</h2><p>' +
        escapeText(record.event?.text ?? "Измерение сохранено.") + "</p></section>" +
        '<section class="statistics-insight"><h2>Что это значит</h2><p>' + insight +
        '</p><button type="button" data-stat-section="' + metric.destination + '">' + metric.action + "</button></section>";
    }
    const alerts: Record<string, MetricId> = {
      pollution_increased: "pollution", happiness_decreased: "happiness", energy_shortage: "energy",
    };
    const alert = [...days].reverse().find(item => item.event && Object.hasOwn(alerts, item.event.code))?.event;
    const first = mode === "first-day";
    const notice = first
      ? actionButton("Первый день — история острова начинается.", "help", "statistics-notice")
      : alert ? `<button type="button" class="statistics-notice statistics-notice--alert" data-stat-metric="${alerts[alert.code]}">${escapeText(alert.text)}</button>` : "";
    return overviewHeading() + time + notice +
      '<div class="statistics-metrics">' + metricIds.map(id => {
        if (!latest) return overviewCard(id, "empty");
        const difference = valueOf(id, latest.metrics) - valueOf(id, days[0].metrics);
        const changed = difference === 0 ? "Без изменений" : `${difference > 0 ? "+" : "−"}${Math.abs(difference)} за период`;
        return overviewCard(id, mode, {
          value: liveValue(id, latest.metrics),
          change: first ? "Первое измерение" : id === "energy"
            ? `Запас мощности: ${latest.metrics.energyProduced - latest.metrics.energyUsed}` : changed,
          summary: first ? "Сегодня начало истории острова." : escapeText(
            alert && alerts[alert.code] === id ? alert.text : metrics[id].legend ?? "Выработка и потребление энергии"),
          plot: livePlot(id, days, latest.day, true),
        });
      }).join("") + "</div>" + (latest ? "" : emptyOverview());
  }

  function display() {
    root.dataset.view = selected ? "metric" : "overview";
    root.innerHTML = '<div class="statistics-screen">' + contents() +
      (error ? '<p role="alert">' + escapeText(error) + "</p>" : "") + "</div>";
    root.setAttribute("aria-busy", String(busy));
    const slot = root.querySelector<HTMLElement>(".statistics-islands");
    if (slot && !busy && !root.hidden) {
      // Если рейтинг недоступен, оставляем карточку без вымышленных лидеров.
      void showLeaders(slot).catch(() => {});
    }
    if (state) showBadge(state.unreadDay !== null);
    syncBrowserTheme();
  }

  function closeVisit() {
    revision++;
    map?.dispose();
    map = undefined;
    target = undefined;
    socialView = undefined;
  }

  function showSocial(view: NonNullable<typeof socialView>, message?: string) {
    socialView = view;
    root.dataset.view = view;
    root.setAttribute("aria-busy", String(!!message));
    if (message) {
      root.innerHTML = `<div class="statistics-screen${view === "rating" ? " statistics-screen--rating" : ""}">
        ${titleDetail(view === "rating" ? "Рейтинг островов" : "Гостевой визит")}
        <p role="status">${message}</p></div>`;
    } else if (view === "rating") {
      root.innerHTML = ranking(board);
    } else if (view === "island") {
      root.innerHTML = `<div class="statistics-screen">${island(target)}</div>`;
      map!.attach(root.querySelector(".statistics-island-map")!, "overview");
    } else {
      root.innerHTML = visit(view === "visit-west", target);
      map!.attach(root.querySelector(".guest-viewport")!, view);
    }
    root.scrollTop = 0;
    root.querySelector<HTMLElement>("#statistics-title")?.focus({ preventScroll: true });
    syncBrowserTheme();
  }

  async function loadSocial(request: { page: number } | { id: string }) {
    const current = ++revision;
    const view = "page" in request ? "rating" : "island";
    showSocial(view, view === "rating" ? "Загружаем рейтинг…" : "Открываем карту…");
    try {
      if ("page" in request) {
        const result = await rating(request.page);
        if (revision !== current) return;
        board = result;
      } else {
        const result = await ((Date.now() < expires && previews.get(request.id)) || islandApi.visit(request.id));
        if (revision !== current) return;
        const scene = await guestMap(result);
        if (revision !== current) return scene.dispose();
        target = result.island;
        map = scene;
      }
      showSocial(view);
    } catch {
      if (revision !== current) return;
      map?.dispose();
      map = undefined;
      showSocial(view, view === "rating" ? "Не удалось загрузить рейтинг." : "Остров временно недоступен.");
      root.setAttribute("aria-busy", "false");
      const retry = document.createElement("button");
      retry.className = "statistics-primary";
      retry.textContent = "Повторить";
      retry.onclick = () => void loadSocial(request);
      root.querySelector(".statistics-screen")?.append(retry);
    }
  }

  async function load() {
    if (busy) return;
    busy = true;
    error = "";
    display();
    try {
      state = await islandApi.statistics();
      day = state.days.at(-1)?.day ?? 1;
      if (state.unreadDay !== null && !root.hidden) {
        state = await islandApi.acknowledge(state.unreadDay);
      }
      window.dispatchEvent(new CustomEvent("island:economy", { detail: { metrics: state.current } }));
    } catch (failure) {
      error = islandError(failure);
    } finally {
      busy = false;
      if (!socialView) display();
    }
  }

  root.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button || button.disabled) return;
    const { statSection, statMetric, statDay, statAction } = button.dataset;
    if (statSection) return openSection(statSection as Section);
    if (statAction === "rating") return void loadSocial({ page: 1 });
    if (button.hasAttribute("data-rating-info")) {
      const dialog = document.createElement("dialog");
      dialog.className = "statistics-help";
      dialog.setAttribute("aria-labelledby", "rating-help-title");
      dialog.innerHTML = `<h2 id="rating-help-title">Как начисляют очки</h2>
        <p>Чем больше жителей и выше их счастье, тем больше очков. Загрязнение снижает результат.</p>
        <p>Очки = жители × счастье × (200 − загрязнение) / 2000. Результат округляется до целого.</p>
        <form method="dialog"><button class="statistics-primary">Понятно</button></form>`;
      dialog.onclose = () => dialog.remove();
      root.append(dialog);
      dialog.showModal();
      return;
    }
    if (button.dataset.page) return void loadSocial({ page: Number(button.dataset.page) });
    if (button.dataset.islandIndex !== undefined) {
      const entry = board?.entries[Number(button.dataset.islandIndex)];
      if (entry) void loadSocial({ id: entry.id });
      return;
    }
    if (statAction === "visit" || statAction === "visit-west") return showSocial(statAction);
    if (statAction === "back" && socialView) {
      if (socialView === "visit" || socialView === "visit-west") return showSocial("island");
      const backToRating = socialView === "island" && board;
      closeVisit();
      if (backToRating) return showSocial("rating");
      display();
      root.scrollTop = 0;
      return;
    }
    if (statMetric) {
      selected = statMetric as MetricId;
      day = state?.days.at(-1)?.day ?? 1;
    } else if (statDay) day = Number(statDay);
    else if (statAction === "help") return helpDialog(root, selected);
    else if (statAction === "back") {
      if (!state) return void load();
      selected = undefined;
    } else return;
    display();
    root.querySelector<HTMLElement>(statDay ? '[data-stat-day="' + day + '"]' : "#statistics-title")?.focus({ preventScroll: true });
  });
  return {
    open() {
      closeVisit();
      selected = undefined;
      root.scrollTop = 0;
      void load();
    },
    close: closeVisit,
  };
}
