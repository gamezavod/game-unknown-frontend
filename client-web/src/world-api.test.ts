import { expect, test, vi } from "vitest";
import { floodDemoFogPreview, floodDemoSave } from "./flood-demo";
import { hexKey } from "./hex";
import type { Cell } from "./map-data";
import { canSelectCell } from "./selection";
import { canChangeForest, forestAction, renderCells, worldApi } from "./world-api";

const meadow: Cell = { q: 1, r: -2, type: "grass", state: "visible", height: 1 };

test("лес доступен только на свободных открытых участках", () => {
  expect(forestAction(meadow)).toBe("plantForest");
  expect(forestAction({ ...meadow, type: "forest" })).toBe("chopForest");
  for (const field of [
    { sapling: true }, { flooded: true }, { state: "unexplored" }, { type: "river" }, { building: "farm" },
  ] as Partial<Cell>[]) expect(forestAction({ ...meadow, ...field })).toBeUndefined();
  expect(canChangeForest({
    serverSavedAt: 1, cells: [meadow], saplings: [{ ...meadow, plantedAt: 1, growthDurationMs: 60000 }],
  }, meadow, "plantForest")).toBe(false);
});

test.each([true, false])("после конфликта версий повторяет посадку лишь на свободном лугу (%s)", async free => {
  const saved = (serverSavedAt: number, saplings: object[]) => Response.json({
    serverSavedAt, data: JSON.stringify({ schemaVersion: 2, progress: { world: { cells: [meadow] }, saplings } }),
  });
  const sapling = { q: 1, r: -2, plantedAt: 1, growthDurationMs: 60000 };
  const current = await saved(2, free ? [] : [sapling]).json();
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ current }, { status: 409 }))
    .mockResolvedValueOnce(saved(3, [sapling]));
  vi.stubGlobal("location", { origin: "http://localhost" });
  vi.stubGlobal("fetch", request);
  try {
    const result = await worldApi.changeForest({ serverSavedAt: 1, cells: [meadow], saplings: [] }, meadow, "plantForest");
    expect(result.changed).toBe(free);
    expect(request).toHaveBeenCalledTimes(free ? 2 : 1);
    expect(result.world.saplings).toEqual([sapling]);
    if (free) expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
      expectedServerSavedAt: 2, action: { type: "plantForest", position: { q: 1, r: -2 } },
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

test("туман не добавляет геометрию закрытых клеток, открытые участки рисуются один раз", () => {
  const home: Cell = { q: 0, r: 0, type: "grass", state: "visible", height: 1.45 };
  const revealed: Cell = { q: 1, r: 0, type: "river", state: "visible", height: 0.04 };
  const initial = { serverSavedAt: 1, cells: [home], saplings: [] };
  expect(renderCells(initial)).toEqual([home]);

  const updated = renderCells({
    ...initial,
    cells: [home, revealed],
    saplings: [{ q: 0, r: 0, plantedAt: 100, growthDurationMs: 60000 }],
  });
  expect(updated.filter((cell) => hexKey(cell) === "1,0")).toEqual([revealed]);
  expect(new Set(updated.map(hexKey)).size).toBe(updated.length);
  expect(updated).toHaveLength(2);
  expect(updated[0]).toMatchObject({ type: "grass", sapling: true });
  expect(home.sapling).toBeUndefined();
});

test("силуэт становится открытой клеткой без дубликата или доступа раньше времени", () => {
  const home: Cell = { q: 0, r: 0, type: "grass", state: "visible", height: 1.45 };
  const preview: Cell = { q: 1, r: 0, type: "forest", state: "unexplored", height: 1.45 };
  const initial = { serverSavedAt: 1, cells: [home], saplings: [], fogPreview: [preview] };
  const framed = renderCells(initial);
  expect(framed).toEqual([home, preview]);
  expect(canSelectCell(framed, 1)).toBe(false);

  const opened: Cell = { ...preview, state: "visible" };
  const expanded = renderCells({ ...initial, cells: [home, opened] });
  expect(expanded).toEqual([home, opened]);
  expect(canSelectCell(expanded, 1)).toBe(true);
});

test("на карте помечаются только подтопленные сервером гексы", () => {
  const flooded: Cell = { q: 1, r: 0, type: "water", state: "visible", height: 0.04 };
  const sea: Cell = { ...flooded, q: 2 };
  const original: Cell = { ...flooded, type: "rock", height: 1.45, variant: 1 };
  const snapshot = { serverSavedAt: 1, cells: [flooded, sea], saplings: [] };
  const rendered = renderCells({ ...snapshot, floodedCells: [original] });
  expect(rendered).toEqual([{ ...original, flooded: true }, sea]);
  expect(canSelectCell(rendered, 0)).toBe(false);
  expect(renderCells(snapshot)).toEqual([flooded, sea]);
});

test("демо показывает соседние закрытые клетки после загрузки серверного сохранения", () => {
  const { world, floodedCells } = JSON.parse(floodDemoSave()).progress;
  const fogPreview = floodDemoFogPreview(world.cells);
  const cells = renderCells({ serverSavedAt: 1, cells: world.cells, saplings: [], fogPreview, floodedCells });

  expect(cells.filter((cell) => cell.flooded)).toHaveLength(5);
  expect(fogPreview.length).toBeGreaterThan(0);
  expect(cells.slice(-fogPreview.length)).toEqual(fogPreview);
  expect(fogPreview.every((cell) => cell.state === "unexplored")).toBe(true);
  expect(canSelectCell(cells, cells.length - 1)).toBe(false);
});
