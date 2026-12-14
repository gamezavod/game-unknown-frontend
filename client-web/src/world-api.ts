import { floodDemo, gameRequest, GameApiError, openWorld } from "./game-api";
import { hexKey, type Axial } from "./hex";
import { isWaterTerrain, parseCells, type Cell } from "./map-data";

interface StoredWorld {
  serverSavedAt: number;
  data: string;
  fogPreview?: unknown;
}

interface Sapling extends Axial {
  plantedAt: number;
  growthDurationMs: number;
}

export interface IslandSnapshot {
  serverSavedAt: number;
  cells: Cell[];
  saplings: Sapling[];
  fogPreview?: Cell[];
  generatorVersion?: number;
  floodedCells?: Cell[];
}

export type ForestAction = "plantForest" | "chopForest";

export function forestAction(cell?: Cell): ForestAction | undefined {
  if (!cell || cell.state !== "visible" || cell.flooded || cell.building || cell.sapling) return;
  if (cell.type === "grass") return "plantForest";
  if (cell.type === "forest") return "chopForest";
}

export function canChangeForest(snapshot: IslandSnapshot, position: Axial, type: ForestAction) {
  const sameCell = (p: Axial) => hexKey(p) === hexKey(position);
  return !snapshot.saplings.some(sameCell) && !snapshot.floodedCells?.some(sameCell)
    && forestAction(snapshot.cells.find(sameCell)) === type;
}

function readWorld(response: StoredWorld): IslandSnapshot {
  const save = JSON.parse(response.data);
  const progress = save?.progress;
  if (save?.schemaVersion !== 2 || !Number.isFinite(response.serverSavedAt) || !Array.isArray(progress?.saplings)) {
    throw new Error("Сохранение острова не поддерживается");
  }
  const cells = parseCells(progress.world?.cells);
  const saplings = progress.saplings as Sapling[];
  const floodedCells = parseCells(progress.floodedCells ?? [], true);
  const byKey = new Map(cells.map((cell) => [hexKey(cell), cell]));
  if (floodedCells.some((cell) => isWaterTerrain(cell.type) || cell.type === "fog" || byKey.get(hexKey(cell))?.type !== "water")) {
    throw new Error("Неверные данные о подтоплении");
  }
  const fogPreview = response.fogPreview === undefined ? undefined : parseCells(response.fogPreview, true);
  if (fogPreview?.some((cell) => cell.state !== "unexplored" || cell.building || cell.type === "fog" || cell.type === "water")) {
    throw new Error("Неверные данные о границе тумана");
  }
  return {
    cells,
    saplings,
    fogPreview,
    generatorVersion: progress.world.generatorVersion,
    floodedCells,
    serverSavedAt: response.serverSavedAt,
  };
}

interface MapLayers {
  cells: Cell[];
  saplings: Axial[];
  floodedCells?: Cell[];
  fogPreview?: Cell[];
}

/** Сцена получает исходный рельеф под водой и силуэты закрытой территории. */
export function renderCells<T extends MapLayers>(snapshot: T): Cell[] {
  const planted = new Set(snapshot.saplings.map(hexKey));
  const opened = new Set(snapshot.cells.map(hexKey));
  const flooded = new Map(snapshot.floodedCells?.map((cell) => [hexKey(cell), cell]));
  return [
    ...snapshot.cells.map((cell) => {
      const key = hexKey(cell);
      const submerged = flooded.get(key);
      if (submerged) return { ...submerged, flooded: true };
      return planted.has(key) ? { ...cell, sapling: true } : cell;
    }),
    ...(snapshot.fogPreview ?? []).filter((cell) => !opened.has(hexKey(cell))),
  ];
}

export const worldApi = {
  async open() {
    const world = readWorld(await openWorld<StoredWorld>());
    if (import.meta.env.DEV && floodDemo && world.generatorVersion === 1 && !world.fogPreview?.length) {
      const { floodDemoFogPreview } = await import("./flood-demo");
      world.fogPreview = floodDemoFogPreview(world.cells);
    }
    return world;
  },
  async load() {
    return readWorld(await gameRequest<StoredWorld>("/game/progress"));
  },
  async changeForest(snapshot: IslandSnapshot, position: Axial, type: ForestAction) {
    const send = async (world: IslandSnapshot) => readWorld(await gameRequest<StoredWorld>("/game/actions", {
      expectedServerSavedAt: world.serverSavedAt,
      action: { type, position: { q: position.q, r: position.r } },
    }));
    if (!canChangeForest(snapshot, position, type)) return { world: snapshot, changed: false };
    try {
      return { world: await send(snapshot), changed: true };
    } catch (error) {
      if (!(error instanceof GameApiError) || error.code !== "stale_world") throw error;
      // Экономика тоже меняет версию. Не применяем старое решение к другой местности.
      const latest = error.currentWorld ? readWorld(error.currentWorld as StoredWorld) : await worldApi.load();
      if (!canChangeForest(latest, position, type)) return { world: latest, changed: false };
      return { world: await send(latest), changed: true };
    }
  },
};
