import { expect, test } from "vitest";
import { stageGoals } from "./settlement-live";
import { renderSettlementBlock } from "./settlement";

test.each(["Ратуша", "Дом № 2", "Парк", "Каменоломня", "Склад"])("буква здания берётся из названия «%s»", name => {
  const html = renderSettlementBlock({ type: "profile", text: [name, "Описание", "Статус"] }, "Buildings");
  expect(html).toContain(`class="settle-letter" aria-hidden="true">${name[0]}</span>`);
  expect(html).toContain(`<h2>${name}</h2>`);
  expect(html).not.toContain(".png");
});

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
