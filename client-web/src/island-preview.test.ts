import { describe, expect, it } from "vitest";
import { previewTiles, previewLeaders } from "./island-preview";
import { previewBuildings } from "./island-preview-buildings";
import { structureNames } from "./map-data";
import type { Cell } from "./map-data";

describe("Миниатюра в статистике", () => {
  const base: Cell = { q: 0, r: 0, height: 1, type: "grass", state: "visible" };

  it("показывает только первые два места в порядке рейтинга", () => {
    const first = { id: "a", rank: 1, score: 560 };
    const second = { id: "b", rank: 2, score: 415 };
    const third = { id: "c", rank: 3, score: 0 };
    expect(previewLeaders([second, third, first])).toEqual([first, second]);
    expect(previewLeaders([first, third])).toEqual([first]);
    expect(previewLeaders([{ ...first, score: 0 }])[0].score).toBe(0);
    expect(previewLeaders([])).toEqual([]);
  });

  it("скрывает туман, неоткрытые и затопленные участки, оставляет просветы под реку", () => {
    expect(previewTiles([
      base,
      { ...base, r: 1, type: "fog" },
      { ...base, r: 2, type: "forest", state: "unexplored" },
      { ...base, r: 3, flooded: true },
      { ...base, r: 4, type: "water" },
      { ...base, r: 5, type: "river" },
    ])).toEqual([base]);
  });

  it("сохраняет ГЭС на открытой реке, даже если базовая модель — склад", () => {
    const dam: Cell = { ...base, type: "river", building: "warehouse", structureType: "hydro" };
    expect(previewTiles([dam, { ...dam, r: 1, state: "unexplored" }])).toEqual([dam]);
  });

  it("предусматривает отдельный рисунок для каждого типа постройки", () => {
    const icons = Object.values(previewBuildings).map(layers => JSON.stringify(layers));
    expect(new Set(icons).size).toBe(Object.keys(structureNames).length);
  });

  it("рисует задние ряды первыми, не меняя клетки игровой сцены", () => {
    const cells: Cell[] = [
      { ...base, building: "townHall" },
      { ...base, r: -1, type: "forest" },
      { ...base, r: -1, q: -1, type: "rock" },
    ];
    const original = [...cells];
    expect(previewTiles(cells)).toEqual([...original].reverse());
    expect(cells).toEqual(original);
  });
});
