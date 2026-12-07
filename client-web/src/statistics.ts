import { eventDays, firstDayEvent, metricIds, metrics, metricValue, overviewCopy, rankedIslands, type HistoryMode, type MetricId } from "./statistics-data";
import { renderStatisticsPlot } from "./statistics-chart";
import { syncBrowserTheme } from "./theme";

type Section = "game" | "technology" | "settlement";
type Screen = "overview" | "metric" | "rating" | "island" | "visit" | "visit-west";
type Action = "back" | "rating" | "island" | "visit" | "visit-west" | "help";

const artRoot = "/ui/penpot-statistics";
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

function period(mode: HistoryMode) {
  const [label, range] = overviewCopy[mode];
  return `<div class="statistics-period"><strong>${label}</strong><small>${range}</small></div>`;
}

function overviewCard(id: MetricId, mode: HistoryMode) {
  const metric = metrics[id];
  if (mode === "empty") return `<section class="statistics-empty-card">
    <h2>${metric.title}</h2><strong>—</strong><p>Первые измерения появятся после игрового дня.</p>
  </section>`;
  const first = mode === "first-day";
  return `<button type="button" class="statistics-metric statistics-metric--${id}" data-stat-metric="${id}">
    <span class="statistics-card-title"><strong>${metric.title}</strong><small aria-hidden="true">Подробнее</small></span>
    <span class="statistics-card-value"><strong>${metricValue(id, first ? 1 : 7)}</strong>
      <small${first ? "" : ' class="statistics-delta"'}>${first ? "Первое измерение" : metric.delta}</small></span>
    <span class="statistics-mini">${themedArt(`mini-${first ? "first" : "week"}-${id}`, "statistics-mini-art")}</span>
    <span class="statistics-card-copy">${first ? "Сегодня начало истории острова." : metric.summary}</span>
  </button>`;
}

function overview(mode: HistoryMode) {
  const notice = mode === "first-day"
    ? actionButton("Первый день — история острова начинается.", "help", "statistics-notice")
    : mode === "week" ? '<button type="button" class="statistics-notice statistics-notice--alert" data-stat-metric="pollution">Загрязнение растёт · Посмотреть причину</button>' : "";
  const empty = mode === "empty"
    ? `<div class="statistics-empty">
        <p>Поиграй на острове: история начнётся<br>после первого игрового дня.</p>
        <button type="button" class="statistics-primary" data-stat-section="game">Вернуться на остров</button>
      </div>`
    : "";
  return `<header class="statistics-heading"><div>${title("Статистика")}
      ${actionButton("", "help", "statistics-info", "Справка по статистике")}</div>
      ${actionButton("Рейтинг", "rating", "statistics-rating")}</header>
    ${period(mode)}${notice}
    <div class="statistics-metrics">${metricIds.map(id => overviewCard(id, mode)).join("")}</div>${empty}`;
}

function graph(id: MetricId) {
  const { axis, legend } = metrics[id];
  const lineLegend = `<span>${themedArt("legend-production", "statistics-legend-art")}Выработка</span>
    <span>${themedArt("legend-use", "statistics-legend-art")}Потребление</span>`;
  return `<figure class="statistics-graph" aria-label="График. ${metrics[id].title}">
    <figcaption class="statistics-legend">${legend ?? lineLegend}</figcaption>
    <div class="statistics-plot-area"><ol aria-hidden="true">${axis.map(value => `<li>${value}</li>`).join("")}</ol>
      <div class="statistics-plot" aria-hidden="true"></div>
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

function ranking() {
  return `${titleDetail("Рейтинг островов")}
    <p class="statistics-rating-note">Выбери остров, чтобы отправиться в гости.</p>
    <div class="statistics-archipelago">${themedArt("archipelago", "statistics-archipelago-art")}
      <ol>${rankedIslands.map(({ name, player, residents, x, y }, i) => {
        const style = `--island-left:${x / 370 * 100}%;--island-top:${y}px`;
        const content = `${themedArt(`island-${i + 1}`, "statistics-island-art")}
          <span class="statistics-island-tag"><strong>${i + 1}</strong><span><b>${name}</b><small>${player} · ${residents} жит.</small></span></span>`;
        return `<li style="${style}">${i === 0 ? actionButton(content, "island", "statistics-island-link") : content}</li>`;
      }).join("")}</ol>
    </div>
    <section class="statistics-rank"><h2>Твоя позиция</h2><div><strong>24</strong>
      <span><b>Твой остров</b><small>Игровой день 7</small></span><b>18</b></div></section>`;
}

function island() {
  return `${titleDetail(featuredIsland)}
    <p class="statistics-island-owner">Остров игрока Лис · 1-е место</p>
    <figure class="statistics-island-map"><img src="${artRoot}/island-map.png" width="1170" height="2532" alt="Карта Фонарного мыса"></figure>
    ${actionButton("Посетить остров", "visit", "statistics-primary statistics-visit-action")}
    <section class="statistics-island-metrics"><h2>Показатели острова</h2>
      <dl>${[["Жители", "64", "population"], ["Счастье", "92 / 100", "happiness"], ["Постройки", "22", "buildings"]].map(([label, value, art]) =>
        `<div><dt>${label}${themedArt(`island-metric-${art}`, "statistics-island-metric-icon")}</dt><dd>${value}</dd></div>`).join("")}</dl></section>`;
}

function visit(west: boolean) {
  return `<div class="statistics-guest" data-coast="${west ? "west" : "settlement"}">
    <img class="statistics-guest-map" src="${artRoot}/island-map.png" width="1170" height="2532"
      alt="${west ? "Западный берег Фонарного мыса" : "Поселение Фонарного мыса"}">
    <div class="statistics-guest-heading">${titleDetail(featuredIsland)}<p>Гостевой визит</p></div>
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

export function mountStatistics(root: HTMLElement, openSection: (section: Section) => void) {
  const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get("stats-preview") : null;
  let mode: HistoryMode = preview === "first-day" || preview === "empty" ? preview : "week";
  let screen: Screen = "overview";
  let selectedMetric: MetricId = "population";
  let selectedDay = 7;
  const notification = document.querySelector<HTMLElement>(".statistics-notification")!;

  function showNotification(visible: boolean) {
    notification.hidden = !visible;
    document.body.classList.toggle("statistics-alert-unread", visible);
  }

  function display(next: Screen, focus = "#statistics-title", preserveScroll = false) {
    const scroll = root.scrollTop;
    screen = next;
    root.dataset.view = screen;
    const isGuest = screen === "visit" || screen === "visit-west";
    if (isGuest) {
      root.innerHTML = visit(screen === "visit-west");
    } else {
      const contents = screen === "metric" ? metricDetail(selectedMetric, selectedDay, mode)
        : screen === "rating" ? ranking() : screen === "island" ? island() : overview(mode);
      const ocean = screen === "rating" ? themedArt("ocean", "statistics-ocean") : "";
      root.innerHTML = `${ocean}<div class="statistics-screen">${contents}</div>`;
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
  return { open() { showNotification(false); display("overview"); } };
}
