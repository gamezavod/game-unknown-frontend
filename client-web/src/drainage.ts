import { samePosition, type Position } from "./match3";

const ordinaryCells: Position[] = [
  { row: 3, column: 1 },
  { row: 3, column: 2 },
];
const drainageCells: Position[] = [
  { row: 4, column: 2 },
  { row: 4, column: 3 },
  { row: 3, column: 3 },
  { row: 2, column: 3 },
  { row: 2, column: 4 },
  { row: 2, column: 5 },
];

export const drainageMoves = 18;

export interface WetProgress {
  dedicated: boolean;
  target: number;
  remaining: Position[];
  cleared: number;
}

export function startWetProgress(flooded: number, dedicated = false): WetProgress | undefined {
  if (!flooded) return;
  const target = dedicated ? Math.min(6, flooded * 2) : 2;
  return { dedicated, target, remaining: (dedicated ? drainageCells : ordinaryCells).slice(0, target), cleared: 0 };
}

/** Вода привязана к ячейкам поля. Перестановка фишек сама по себе её не убирает. */
export function clearWetCells(wet: WetProgress | undefined, affected: Position[]): WetProgress | undefined {
  if (!wet) return;
  const remaining = wet.remaining.filter((position) => !affected.some((cell) => samePosition(position, cell)));
  if (remaining.length === wet.remaining.length) return wet;
  return { ...wet, remaining, cleared: wet.target - remaining.length };
}

const plural = new Intl.PluralRules("ru");

export function islandCellCount(count: number) {
  const form = plural.select(count);
  return `${count} ${form === "one" ? "клетка" : form === "few" ? "клетки" : "клеток"}`;
}

export function floodedTitle(count: number) {
  return `${plural.select(count) === "one" ? "Подтоплена" : "Подтоплено"} ${islandCellCount(count)}`;
}

export function drainedTitle(count: number) {
  return `${plural.select(count) === "one" ? "Осушена" : "Осушено"} ${islandCellCount(count)}`;
}
