import { expect, test } from "vitest";
import { clearWetCells, startWetProgress } from "./drainage";

test("мокрые ячейки появляются только при подтоплении и ограничены планом смены", () => {
  expect(startWetProgress(0, true)).toBeUndefined();
  expect(startWetProgress(5)).toMatchObject({ target: 2, dedicated: false });
  expect(startWetProgress(1, true)).toMatchObject({ target: 2, dedicated: true });
  expect(startWetProgress(2, true)).toMatchObject({ target: 4 });
  expect(startWetProgress(9, true)).toMatchObject({ target: 6 });
});

test("каждая мокрая ячейка учитывается только один раз за каскад или молнию", () => {
  const wet = startWetProgress(2)!;
  const [first, second] = wet.remaining;
  expect(clearWetCells(wet, [{ row: 0, column: 0 }])).toBe(wet);
  const partial = clearWetCells(wet, [first, first])!;
  expect(partial).toMatchObject({ target: 2, cleared: 1, remaining: [second] });
  expect(clearWetCells(partial, [first, second])).toMatchObject({ cleared: 2, remaining: [] });
  expect(wet.cleared).toBe(0);
});
