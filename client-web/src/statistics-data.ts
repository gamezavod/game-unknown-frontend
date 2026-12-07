export const metricIds = ["population", "energy", "pollution", "happiness"] as const;
export type MetricId = typeof metricIds[number];
export type HistoryMode = "week" | "first-day" | "empty";

interface Metric {
  title: string;
  values: readonly number[];
  consumption?: readonly number[];
  axis: readonly number[];
  legend?: string;
  delta: string;
  summary: string;
  insight: string;
  action: string;
  destination: "technology" | "settlement";
  definition: string;
  scale: string;
}

export const metrics: Record<MetricId, Metric> = {
  population: {
    title: "Население",
    values: [12, 12, 14, 14, 16, 16, 18],
    axis: [20, 10, 0],
    legend: "Количество жителей",
    delta: "+6 за неделю",
    summary: "Новые дома помогли заселить 6 жителей.",
    insight: "После строительства дома заселились ещё 2 жителя.",
    action: "Открыть жителей",
    destination: "settlement",
    definition: "Все жители острова, включая особых. Свободные места в домах позволяют приглашать новых жителей.",
    scale: "По вертикали — число жителей. Отсчёт начинается с нуля.",
  },
  energy: {
    title: "Энергия",
    values: [12, 12, 12, 24, 24, 24, 24],
    consumption: [8, 9, 11, 15, 17, 20, 22],
    axis: [40, 20, 0],
    delta: "Запас мощности: 2",
    summary: "Выработки хватает, но запас стал меньше.",
    insight: "Выработка прежняя, а потребление растёт вместе с островом.",
    action: "Изучить чистую энергию",
    destination: "technology",
    definition: "Выработка — сколько энергии дают станции. Потребление — сколько нужно острову. Когда вторая линия выше первой, энергии не хватает.",
    scale: "По вертикали — условные единицы энергии за игровой день.",
  },
  pollution: {
    title: "Загрязнение",
    values: [6, 6, 8, 18, 22, 23, 24],
    axis: [100, 50, 0],
    legend: "Шкала от 0 до 100",
    delta: "+18 за неделю",
    summary: "Загрязнение выросло после запуска станции.",
    insight: "Угольная станция продолжает работать — загрязнение растёт.",
    action: "Посмотреть технологии",
    destination: "technology",
    definition: "Чем меньше загрязнение, тем лучше жителям. Дымящие постройки увеличивают показатель. Чистая энергия помогает сдержать его рост.",
    scale: "Шкала: от 0 до 100. По горизонтали — игровые дни.",
  },
  happiness: {
    title: "Счастье",
    values: [80, 81, 82, 77, 74, 73, 72],
    axis: [100, 50, 0],
    legend: "Шкала от 0 до 100",
    delta: "−8 за неделю",
    summary: "Рост загрязнения снизил счастье жителей.",
    insight: "Загрязнение выросло, и счастье жителей начало снижаться.",
    action: "Открыть поселение",
    destination: "settlement",
    definition: "Общее благополучие жителей. На него влияют питание, вода, энергия, загрязнение и соседство построек.",
    scale: "Шкала: от 0 до 100. По горизонтали — игровые дни.",
  },
};

export const overviewCopy: Record<HistoryMode, [period: string, range: string]> = {
  week: ["Последние 7 игровых дней", "Дни 1–7"],
  "first-day": ["Первый игровой день", "День 1"],
  empty: ["История острова", "Пока пусто"],
};

export const eventDays: Partial<Record<number, [title: string, text: string]>> = {
  3: ["Заселён новый дом", "Число жителей выросло до 14."],
  4: ["Запущена угольная станция", "Энергии больше; загрязнение начало расти."],
  7: ["Новый дом готов", "Ещё 2 жителя переехали на остров."],
};

export const firstDayEvent = ["Начало наблюдений", "Измерение сохранено. Значимых событий не было."] as const;

const people = new Intl.PluralRules("ru");
const residentForms = { one: "житель", few: "жителя", many: "жителей", other: "жителей", zero: "жителей", two: "жителя" };
export function metricValue(id: MetricId, day: number) {
  const { values, consumption } = metrics[id];
  const value = values[day - 1];
  if (id === "population") return `${value} ${residentForms[people.select(value)]}`;
  return consumption ? `${value} / ${consumption[day - 1]} ед.` : `${value} / 100`;
}

export const rankedIslands = [
  { name: "Фонарный мыс", player: "Лис", residents: 64, x: 18, y: 0 },
  { name: "Рябиновый берег", player: "Марта", residents: 58, x: 211, y: 31 },
  { name: "Тихая бухта", player: "Ива", residents: 53, x: 0, y: 205.5 },
  { name: "Зелёный утёс", player: "Север", residents: 47, x: 180, y: 184.5 },
  { name: "Каменный залив", player: "Тая", residents: 39, x: 27, y: 359 },
  { name: "Медовый остров", player: "Мира", residents: 31, x: 214, y: 384 },
] as const;
