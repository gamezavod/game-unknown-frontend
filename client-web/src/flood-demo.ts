import cells from "./data/cells.json";
import { hexKey, hexNeighbors } from "./hex";
import { parseCells, type Cell } from "./map-data";

const submerged = new Set(["-4,4", "0,3", "1,3", "-1,4", "0,4"]);

/** Статическая карта демо содержит свой ряд силуэтов у края тумана. */
export function floodDemoFogPreview(opened: Cell[]): Cell[] {
  const visible = new Set(opened.map(hexKey));
  return parseCells(cells).filter((cell) =>
    cell.state === "unexplored" && !visible.has(hexKey(cell))
    && hexNeighbors(cell).some((neighbor) => visible.has(hexKey(neighbor))),
  );
}

export function floodDemoSave() {
  const land = cells.filter((cell) => cell.state === "visible");
  return JSON.stringify({
    schemaVersion: 2,
    savedAt: 0,
    serverSavedAt: null,
    revision: 0,
    cloudPending: false,
    progress: {
      world: {
        seed: "flood-demo",
        generatorVersion: 1,
        cells: land.map((cell) => submerged.has(hexKey(cell)) ? { ...cell, type: "water", height: 0.04 } : cell),
      },
      saplings: [],
      excavationSites: [],
      activeExcavation: null,
      collection: [],
      completedShifts: 0,
      floodedCells: land.filter((cell) => submerged.has(hexKey(cell))),
    },
  });
}
