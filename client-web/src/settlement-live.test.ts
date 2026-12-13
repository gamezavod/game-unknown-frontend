import { expect, test } from "vitest";
import { stageGoals } from "./settlement-live";

const city = {
  nextPopulation: 50, nextHappiness: 55, nextPollution: 60,
  metrics: { population: 51, happiness: 54, pollution: 61, energyProduced: 5, energyUsed: 6 },
};

test("при достаточном населении показывает, что ещё мешает перейти в город", () => {
  expect(stageGoals(city)).toEqual(["счастье от 55", "загрязнение до 60"]);
  const metrics = { ...city.metrics, happiness: 55, pollution: 60 };
  expect(stageGoals({ ...city, metrics })).toEqual([]);
  expect(stageGoals({ ...city, metrics: { ...metrics, population: 48 } })).toEqual(["ещё 2 жителя"]);
});

test("у эко-города нет следующей ступени", () => {
  expect(stageGoals({ ...city, nextPopulation: null, nextHappiness: null, nextPollution: null })).toEqual([]);
});
