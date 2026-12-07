import { forest, research, technologyNames, type ResearchId, type TechnologyId } from "./technology-data";

type TopicId = Exclude<TechnologyId, "hydro">;
type Category = "energy" | "nature";
type View = { page: "list" } | { page: "research" | "facts" | "quiz" | "correct" | "wrong"; id: TopicId };
type Status = "locked" | "ready" | "running" | "fast" | "done";
type ResearchLog = Partial<Record<ResearchId, { end: number; bonusAt?: number }>>;

const categories = {
  energy: { name: "Энергия", ids: ["wind", "solar", "battery", "hydro"] },
  nature: { name: "Природа", ids: ["forest", "recycling"] },
} as const;
const categoryKeys = ["energy", "nature"] as const;
const next: Partial<Record<ResearchId, ResearchId>> = { wind: "solar", solar: "battery" };
const lockedCopy = {
  solar: "Сначала изучи энергию ветра",
  battery: "Сначала изучи солнечную энергию",
  hydro: "Нужна ступень «Город»",
  wind: "",
  forest: "",
  recycling: "",
};
const artRoot = "/ui/penpot-technology";
const logKey = "gamezavod:technology";
const minute = 60_000;

function readLog(): ResearchLog {
  try {
    const saved = JSON.parse(localStorage.getItem(logKey) ?? "null") as ResearchLog | null;
    const valid: ResearchLog = {};
    for (const id of Object.keys(research) as ResearchId[]) {
      const entry = saved?.[id];
      if (entry && Number.isFinite(entry.end) && (entry.bonusAt === undefined || Number.isFinite(entry.bonusAt))) {
        valid[id] = entry;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function timeLabel(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return [minutes && `${minutes} мин`, remainder && `${remainder} с`].filter(Boolean).join(" ") || "0 мин";
}

function icon(name: string, size: number) {
  const directory = name === "arrow-back" ? "/ui/penpot-settlement" : artRoot;
  return `<span class="tech-icon" style="--icon:url('${directory}/${name}.svg');--icon-size:${size}px" aria-hidden="true"></span>`;
}

function meter(value: number, max: number, label: string, kind = "", timing = "") {
  return `<progress class="tech-meter ${kind}" max="${max}" value="${value}" aria-label="${label}" ${timing}></progress>`;
}

function card(title: string, copy: string, kind = "") {
  return `<section class="tech-card ${kind}"><h2>${title}</h2><p>${copy}</p></section>`;
}

function button(label: string, action: string, primary = false) {
  return `<button type="button" class="tech-action${primary ? " tech-action--primary" : ""}" data-action="${action}">${label}</button>`;
}

function footer(...actions: string[]) {
  return `<div class="tech-footer">${actions.join("")}</div>`;
}

export function mountTechnology(root: HTMLElement) {
  let category: Category = "energy";
  let view: View = { page: "list" };
  let log = readLog();
  let now = Date.now();
  let timer: number | undefined;

  function storeLog() {
    try { localStorage.setItem(logKey, JSON.stringify(log)); } catch { /* Состояние доступно в текущей вкладке. */ }
  }

  function status(id: TechnologyId): Status {
    if (id === "forest") return "done";
    if (id === "hydro") return "locked";
    const entry = log[id];
    if (entry) return entry.end <= now ? "done" : entry.bonusAt === undefined ? "running" : "fast";
    if ((id === "solar" && status("wind") !== "done") || (id === "battery" && status("solar") !== "done")) return "locked";
    return "ready";
  }

  function elapsedPercent(id: ResearchId) {
    const entry = log[id];
    if (!entry) return 0;
    const duration = research[id].minutes * minute;
    const remaining = entry.bonusAt === undefined
      ? entry.end - now
      : Math.max(0, entry.end - entry.bonusAt) * 2 - Math.max(0, now - entry.bonusAt) * 2;
    return Math.max(0, Math.min(100, Math.floor((1 - remaining / duration) * 100)));
  }

  function timing(id: ResearchId) {
    return timeLabel((log[id]?.end ?? now) - now);
  }

  function renderList() {
    const counts = { energy: 0, nature: 0 };
    for (const key of categoryKeys) counts[key] = categories[key].ids.filter(id => status(id) === "done").length;
    const { name, ids } = categories[category];
    const total = counts.energy + counts.nature;
    return `<header class="tech-main-heading"><h1 tabindex="-1">Технологии</h1>${icon("biotech", 28)}</header>
      <section class="tech-total">
        <div><strong>${total} / 6</strong><span>технологий изучено</span></div>
        ${meter(total, 6, "Всего изучено технологий")}
        <p>Исследования продолжаются без тебя</p>
      </section>
      <div class="tech-tabs" role="group" aria-label="Раздел технологий">
        ${categoryKeys.map(key => `<button type="button" data-category="${key}" aria-pressed="${key === category}">
          ${categories[key].name} · ${counts[key]}/${categories[key].ids.length}</button>`).join("")}
      </div>
      <section class="tech-category" aria-labelledby="technology-category">
        <div class="tech-category-heading"><h2 id="technology-category">${name}</h2><span>${counts[category]} из ${ids.length}</span></div>
        ${meter(counts[category], ids.length, `Изучено в разделе «${name}»`)}
        <div class="tech-list">${ids.map(renderListItem).join("")}</div>
      </section>
      ${category === "nature" ? `<div class="tech-footer">${card("Забота об острове", "Деревья и переработка помогают развивать поселение и беречь его природу.")}</div>` : ""}`;
  }

  function renderListItem(id: TechnologyId) {
    const state = status(id);
    const active = state === "running" || state === "fast";
    const timed = id as ResearchId;
    const text = state === "locked" ? lockedCopy[id]
      : state === "done" ? "Изучено"
      : active ? `Исследуется · ${timing(timed)}` : `Можно исследовать · ${research[timed].minutes} мин`;
    const body = `<span class="tech-badge">${icon(id, 24)}</span>
      <span class="tech-list-copy"><strong>${technologyNames[id]}</strong><small ${active ? `data-time="${id}"` : ""}>${text}</small>
      ${active ? meter(elapsedPercent(timed), 100, technologyNames[id], "tech-meter--small", `data-meter="${id}"`) : ""}</span>
      ${icon(state === "locked" ? "lock" : state === "done" ? "check" : "chevron", 18)}`;
    const className = `tech-list-item tech-list-item--${state}`;
    return state === "locked" ? `<div class="${className}">${body}</div>` :
      `<button type="button" class="${className}" data-topic="${id}">${body}</button>`;
  }

  function renderHero(id: TopicId, label: string, quiz = false) {
    const topic = id === "forest" ? forest : research[id];
    const text = quiz ? "Один верный ответ сократит время исследования вдвое. Ошибка ничего не отнимет." : topic.benefit;
    return `<section class="tech-card tech-hero"><div><span class="tech-badge">${icon(id, 24)}</span>
      <div><h2>${topic.title}</h2><p>${label}</p></div></div><p>${text}</p></section>`;
  }

  function renderResearch(id: TopicId, state: Status) {
    if (id === "forest" || state === "done") {
      const topic = id === "forest" ? forest : research[id];
      const target = id === "forest" ? undefined : next[id];
      return renderHero(id, "Изучено") + card("Возможность открыта", topic.unlocked) +
        footer(button(target ? `Дальше: ${technologyNames[target]}` : "К технологиям", target ? "next" : "list", true));
    }
    if (state === "running" || state === "fast") {
      const fast = state === "fast";
      return renderHero(id, fast ? "Исследуется · бонус ×2" : "Исследуется") +
        `<section class="tech-card tech-research-progress"><div><h2>Исследование идёт</h2><span data-percent="${id}">${elapsedPercent(id)}%</span></div>
          ${meter(elapsedPercent(id), 100, "Ход исследования", "tech-meter--large", `data-meter="${id}"`)}
          <p data-time="${id}">Осталось ${timing(id)}</p></section>` +
        (fast ? card("Бонус ×2 уже действует", "Ты верно ответил на вопрос. Оставшееся время исследования сократилось вдвое.") :
          `<div class="tech-quiz-invitation">${card("Ускорь исследование вдвое", "Ответь на вопрос. Ошибка ничего не отнимет.", "tech-quiz-prompt")}
            ${button("Ответить на вопрос", "quiz")}</div>`) +
        footer(button("К технологиям", "list", true));
    }
    const topic = research[id];
    return renderHero(id, "Доступно для исследования") +
      `<section class="tech-card tech-cost"><div class="tech-cost-heading"><h2>Для исследования</h2><small>Нужно / есть</small></div>
        <div>${icon("stone", 20)}<span>Камень</span><strong>${topic.stone}</strong></div>
        <div>${icon("iron", 20)}<span>Железо</span><strong>${topic.iron}</strong></div>
        <div>${icon("schedule", 18)}<small>${topic.minutes} минут</small></div></section>
      <p class="tech-hint">Ресурсы спишутся при старте. Исследование продолжится, даже когда ты выйдешь из игры.</p>` +
      footer(button("Начать исследование", "start", true));
  }

  function renderFacts(id: TopicId) {
    const topic = id === "forest" ? forest : research[id];
    const [publisher, url] = topic.source;
    return `<section class="tech-card tech-diagram"><h2>Как это устроено</h2>
      <div class="tech-diagram-steps">${topic.diagram.map(([art, label]) =>
        `<div>${icon(art, 24)}<p>${label}</p></div>`).join(icon("arrow-forward", 18))}</div></section>
      <div class="tech-facts">${topic.facts.map(([title, copy]) => card(title, copy)).join("")}</div>
      <a class="tech-source" href="${url}" target="_blank" rel="noopener">${icon("book", 22)}
        <span>Источник: ${publisher}<small>Открыть материал ↗</small></span></a>`;
  }

  function renderQuiz(id: ResearchId) {
    const quiz = research[id].quiz;
    return renderHero(id, "Необязательный вопрос", true) +
      `<section class="tech-card tech-question"><p>ВОПРОС ПО ТЕМЕ</p><h2>${quiz.question}</h2></section>
      <div class="tech-answers">${quiz.answers.map((answer, index) => button(answer, index === 0 ? "correct" : "wrong")).join("")}</div>` +
      footer(button("Продолжить без ответа", "research"));
  }

  function renderFeedback(id: ResearchId, correct: boolean) {
    return `<section class="tech-card tech-feedback${correct ? " tech-feedback--correct" : ""}">
      ${icon(correct ? "check" : "book", 40)}
      <h2>${correct ? "Верно! Время сократится вдвое" : "Давай разберёмся"}</h2><p>${research[id].quiz.explanation}</p></section>` +
      (correct ? card(`Осталось ${timing(id)} вместо ${research[id].minutes}`,
        "Бонус применяется один раз. Дальше можно вернуться к развитию острова.") +
        footer(button("Продолжить с бонусом ×2", "research", true))
        : card("Исследование продолжается", "Ничего не потеряно: ресурсы и прогресс сохранены. Можешь попробовать ещё раз.") +
        footer(button("Попробовать ещё раз", "quiz", true), button("Продолжить исследование", "research")));
  }

  function renderDetail(id: TopicId, page: Exclude<View["page"], "list">) {
    const tabbed = page === "facts" || page === "research";
    const title = tabbed ? technologyNames[id] : page === "quiz" ? "Вопрос по теме" : "Ответ на вопрос";
    const header = `<header class="tech-detail-heading"><button type="button" class="tech-back" aria-label="Назад"
      data-action="${page === "research" ? "list" : "research"}">${icon("arrow-back", 22)}</button><h1 tabindex="-1">${title}</h1></header>`;
    if (tabbed) {
      const tabs = `<div class="tech-tabs" role="group" aria-label="О технологии">
        <button type="button" data-action="research" aria-pressed="${page === "research"}">Исследование</button>
        <button type="button" data-action="facts" aria-pressed="${page === "facts"}">Факты</button></div>`;
      return header + tabs + (page === "facts" ? renderFacts(id) : renderResearch(id, status(id)));
    }
    if (id === "forest") return header;
    return header + (page === "quiz" ? renderQuiz(id) : renderFeedback(id, page === "correct"));
  }

  function display(focus = "h1") {
    const { page } = view;
    root.dataset.page = page;
    root.dataset.topic = page === "list" ? "" : view.id;
    root.dataset.state = page === "list" ? "" : status(view.id);
    root.innerHTML = `<div class="tech-screen">${page === "list" ? renderList() : renderDetail(view.id, page)}</div>`;
    root.scrollTop = 0;
    if (focus) root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }

  function refreshTime() {
    const previous = now;
    now = Date.now();
    if (Object.values(log).some(entry => entry.end > previous && entry.end <= now) &&
        (view.page === "list" || view.page === "research" || view.page === "quiz")) {
      if (view.page === "quiz" && status(view.id) === "done") view = { page: "research", id: view.id };
      display("");
    }
    for (const element of root.querySelectorAll<HTMLElement>("[data-time], [data-percent], [data-meter]")) {
      const data = element.dataset;
      const id = (data.time ?? data.percent ?? data.meter) as ResearchId;
      if (element instanceof HTMLProgressElement) element.value = elapsedPercent(id);
      else if (data.percent) element.textContent = `${elapsedPercent(id)}%`;
      else element.textContent = `${view.page === "list" ? "Исследуется · " : "Осталось "}${timing(id)}`;
    }
  }

  root.addEventListener("click", (event) => {
    const selected = (event.target as Element).closest("button");
    if (!selected) return;
    const data = selected.dataset;
    now = Date.now();
    if (data.category) {
      category = data.category as Category;
      return display(`[data-category="${category}"]`);
    }
    if (data.topic) {
      view = { page: "research", id: data.topic as TopicId };
      return display();
    }
    if (data.action === "list") {
      view = { page: "list" };
      return display();
    }
    if (view.page === "list") return;
    const { id } = view;
    if (data.action === "facts" || data.action === "research") {
      const fromTab = selected.parentElement?.classList.contains("tech-tabs");
      view = { page: data.action, id };
      return display(fromTab ? `[data-action="${data.action}"]` : "h1");
    }
    if (id === "forest") return;
    const state = status(id);
    switch (data.action) {
      case "next": {
        const target = next[id];
        if (target && state === "done") view = { page: "research", id: target };
        break;
      }
      case "start":
        if (state === "ready") {
          log[id] = { end: now + research[id].minutes * minute };
          storeLog();
        }
        break;
      case "quiz":
      case "correct":
      case "wrong": {
        if (state !== "running") {
          view = { page: "research", id };
          break;
        }
        const entry = log[id]!;
        if (data.action === "correct") {
          log[id] = { end: now + (entry.end - now) / 2, bonusAt: now };
          storeLog();
        }
        view = { page: data.action, id };
        break;
      }
    }
    display();
  });

  if (import.meta.env.DEV) {
    root.addEventListener("technology:preview", (event) => {
      const detail = (event as CustomEvent<{ view: View; category?: Category; log?: ResearchLog }>).detail;
      view = detail.view;
      category = detail.category ?? "energy";
      log = detail.log ?? {};
      now = Date.now();
      display("");
    });
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== logKey) return;
    log = readLog();
    now = Date.now();
    if (!root.hidden) display("");
  });

  return {
    open() {
      now = Date.now();
      view = { page: "list" };
      display();
      if (timer === undefined) timer = window.setInterval(refreshTime, 1_000);
    },
    close() {
      window.clearInterval(timer);
      timer = undefined;
    },
  };
}
