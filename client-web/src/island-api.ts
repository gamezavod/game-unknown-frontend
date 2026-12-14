import { gameRequest, newGameId } from "./game-api";
import type { Axial } from "./hex";
import type { Cell, Terrain } from "./map-data";
import type { ShiftId } from "./match3";
import type { ResourceId, Warehouse } from "./match3-api";
import type { TechnologyId } from "./technology-data";

export interface Metrics {
  population: number;
  energyProduced: number;
  energyUsed: number;
  pollution: number;
  happiness: number;
}

interface Versioned {
  serverSavedAt: number;
  warehouse: Warehouse;
}

export interface BuildingState {
  id: string;
  buildingType: string;
  name: string;
  position: Axial;
  housing: number;
  residents: number;
  moveIn: boolean;
  workers: number;
  maxWorkers: number;
  shiftId: ShiftId | null;
  shiftMoves: number | null;
}

export type Resources = Partial<Record<ResourceId, number>>;

export interface Plan {
  buildingType: string;
  name: string;
  cost: Resources;
  terrain: Terrain[];
  reason: string | null;
}

export interface Applicant {
  specialty: "archaeologist" | "agronomist" | "architect";
  name: string;
  benefit: string;
  status: "pending" | "accepted" | "refused";
  residenceId: string | null;
  reason: string | null;
}

export interface SettlementState extends Versioned {
  metrics: Metrics;
  housing: number;
  freeWorkers: number;
  waterSupply: number;
  stage: "camp" | "village" | "settlement" | "city" | "ecoCity";
  nextPopulation: number | null;
  nextHappiness: number | null;
  nextPollution: number | null;
  buildings: BuildingState[];
  catalog: Plan[];
  applicants: Applicant[];
}

export type SettlementCommand =
  | { type: "build"; buildingType: string; position: Axial }
  | { type: "move"; buildingId: string; position: Axial }
  | { type: "moveIn"; buildingId: string; enabled: boolean }
  | { type: "workers"; buildingId: string; count: number }
  | { type: "decide"; specialty: Applicant["specialty"]; decision: "accept" | "later" | "refuse" };

export interface TechnologyState {
  id: TechnologyId;
  name: string;
  status: "locked" | "ready" | "running" | "fast" | "done";
  reason: string | null;
  cost: Resources;
  durationMs: number;
  startedAt: number | null;
  finishesAt: number | null;
  acceleratedAt: number | null;
}

export interface TechnologiesState extends Versioned {
  serverNow: number;
  technologies: TechnologyState[];
}

export interface ResearchQuestion {
  questionId: string;
  question: string;
  answers: string[];
}

export interface ResearchAnswer {
  correct: boolean;
  correctAnswer: string;
  explanation: string;
  state: TechnologiesState;
}

export interface Observation {
  day: number;
  metrics: Metrics;
  event: { code: string; text: string } | null;
}

export interface StatisticsState {
  currentDay: number;
  current: Metrics;
  days: Observation[];
  unreadDay: number | null;
}

export interface RatingEntry {
  id: string;
  name: string;
  player: string;
  rank: number;
  score: number;
  population: number;
  buildings: number;
  happiness: number;
  day: number;
}

export interface RatingPage {
  entries: RatingEntry[];
  own: RatingEntry;
  total: number;
  page: number;
  pages: number;
}

export interface IslandVisit {
  island: RatingEntry;
  cells: Cell[];
  floodedCells: Cell[];
  saplings: Axial[];
}

export function escapeText(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character] ?? character));
}

export function demoSections() {
  if (!import.meta.env.DEV) return false;
  const params = new URLSearchParams(location.search);
  return params.has("match3-preview") || params.has("stats-preview");
}

export function islandError(error: unknown) {
  if (error instanceof Error) {
    const messages: Record<string, string> = {
      insufficient_resources: "На складе не хватает ресурсов.",
      invalid_placement: "Выбери свободную открытую клетку подходящей местности.",
      workers_unavailable: "Нет столько свободных работников.",
      residence_required: "Сначала построй свободную резиденцию.",
      idempotency_conflict: "Действие уже обработано.",
      stale_world: "Остров обновился. Проверь выбранную клетку и подтверди ещё раз.",
      research_unavailable: "Исследование обновилось. Проверь его состояние.",
      api_error: "Состояние острова обновилось. Попробуй ещё раз.",
    };
    if (messages[error.message]) return messages[error.message];
  }
  return "Не удалось связаться с островом. Попробуй ещё раз.";
}

export const islandApi = {
  rating: (page: number) => gameRequest<RatingPage>("/game/rating?page=" + page),
  visit: (id: string) => gameRequest<IslandVisit>("/game/islands/" + encodeURIComponent(id)),
  settlement: () => gameRequest<SettlementState>("/game/settlement/state"),
  settlementAction: (expectedServerSavedAt: number, action: SettlementCommand) =>
    gameRequest<SettlementState>("/game/settlement/actions", { expectedServerSavedAt, action }, newGameId()),
  technologies: () => gameRequest<TechnologiesState>("/game/technologies/state"),
  start: (id: TechnologyId, expectedServerSavedAt: number) =>
    gameRequest<TechnologiesState>("/game/technologies/" + id + "/start", { expectedServerSavedAt }, newGameId()),
  question: (id: TechnologyId) =>
    gameRequest<ResearchQuestion>("/game/technologies/" + id + "/question"),
  answer: (id: TechnologyId, expectedServerSavedAt: number, questionId: string, answerNumber: number) =>
    gameRequest<ResearchAnswer>("/game/technologies/" + id + "/question",
      { expectedServerSavedAt, questionId, answerNumber }, newGameId()),
  statistics: () => gameRequest<StatisticsState>("/game/statistics"),
  acknowledge: (day: number) => gameRequest<StatisticsState>("/game/statistics/read", { day }),
};
