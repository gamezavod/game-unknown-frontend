import type { Board, ChipId, ShiftId } from "./match3";
import type { WetProgress } from "./drainage";
import type { Axial } from "./hex";
import type { Metrics } from "./island-api";
import { gameRequest as request, withGuestWorld } from "./game-api";
export { GameApiError as Match3ApiError } from "./game-api";
export { newGameId as newMatch3RunId } from "./game-api";

export type ResourceId = "wood" | "food" | "stone" | "iron";
export type Warehouse = Record<ResourceId, { amount: number; limit: number }>;

export interface Goal {
  type: "collect" | "amphora";
  chipId: ChipId | null;
  target: number;
  bonus: number;
  targetDepth: number | null;
}

export interface ShiftView {
  shiftId: ShiftId;
  buildingId?: string;
  goal: Goal;
  moves: number;
  moveBreakdown?: {
    base: number;
    forest: number;
    happiness: number;
  };
  charges: number;
  assignedWorkers: number;
  available: boolean;
  reasons: { code: string; message: string }[];
}

export interface Match3Result {
  runId: string;
  serverSavedAt: number;
  shiftId: ShiftId;
  resourceId: ResourceId | null;
  collected: number;
  bonus: number;
  credited: number;
  overflow: number;
  goalReached: boolean;
  warehouse: Warehouse;
  dig: { savedDepth: number; revealedCell: Axial | null } | null;
  drain?: DrainResult | null;
}

export interface DrainResult {
  dedicated: boolean;
  byClearing: number;
  byPlan: number;
  target: number;
  remaining: number;
}

export interface Match3Question {
  id: string;
  question: string;
  answers: [string, string, string];
}

export interface Match3Answer {
  correct: boolean;
  correctAnswer: string;
  explanation: string;
  extraBonus: number;
  totalBonus: number;
  credited: number;
  overflow: number;
  warehouse: Warehouse;
  serverSavedAt: number;
  drainedCells?: number;
  floodedCount?: number | null;
}

export interface Match3Run {
  runId: string;
  buildingId?: string;
  shiftId: ShiftId;
  board: Board;
  goal: Goal;
  movesLeft: number;
  chargesLeft: number;
  collected: number;
  digDepth: number;
  revision: number;
  clientManaged: boolean;
  excavationSiteId: string | null;
  wet?: WetProgress | null;
}

export interface Match3State {
  playerId: string;
  serverSavedAt: number;
  warehouse: Warehouse;
  digDepth: number;
  excavation: { siteId: string } | null;
  shifts: ShiftView[];
  activeRun: Match3Run | null;
  lastResult: Omit<Match3Result, "serverSavedAt"> | null;
  floodedCount?: number;
  islandMetrics?: Metrics;
  statisticsUnreadDay?: number;
}

export interface ClientResult {
  runId: string;
  shiftId: ShiftId;
  movesLeft: number;
  chargesLeft: number;
  collected: number;
  digDepth: number;
  digStartDepth?: number;
  excavationSiteId?: string;
  legacyRevision?: number;
  wet?: WetProgress;
}

const prefix = "/game/match3";
export const match3Api = {
  state(buildingId?: string) {
    const query = buildingId ? "?building_id=" + encodeURIComponent(buildingId) : "";
    return withGuestWorld(() => request<Match3State>(prefix + "/state" + query));
  },
  startBuilding(shiftId: ShiftId, buildingId: string, key: string) {
    return request<Match3Run>(prefix + "/runs", { shiftId, buildingId }, key);
  },
  pause(result: ClientResult, board: Board) {
    return request<Match3Run>(`${prefix}/pause`, { ...result, board });
  },
  saveResult(result: ClientResult) {
    return request<Match3Result>(`${prefix}/results`, result);
  },
  question(runId: string) {
    return request<Match3Question & { answer: Match3Answer | null }>(`${prefix}/results/${runId}/question`);
  },
  answer(runId: string, questionId: string, answerNumber: number) {
    return request<Match3Answer>(`${prefix}/results/${runId}/question`, { questionId, answerNumber });
  },
};
