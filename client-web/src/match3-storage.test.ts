import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readShift, writeShift } from "./match3-storage";

function storage() {
  const values = new Map<string, string>();
  return {
    setItem: (key: string, value: string) => values.set(key, value),
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
  };
}

const key = "match3:run:1";
beforeEach(() => {
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
});
afterEach(() => { vi.unstubAllGlobals(); });

test("после закрытия вкладки у того же игрока остаётся последний ход", () => {
  writeShift(key, "22");
  writeShift(key, "21");
  vi.stubGlobal("sessionStorage", storage());
  expect(readShift(key)).toBe("21");
  expect(readShift("match3:run:2")).toBeNull();
});

test("копия из старой вкладки переносится один раз и удаляется после завершения", () => {
  sessionStorage.setItem(key, "21");
  const previous = readShift(key);
  expect(previous).toBe("21");
  writeShift(key, previous!);
  expect(sessionStorage.getItem(key)).toBeNull();
  expect(localStorage.getItem(key)).toBe("21");
  writeShift(key);
  expect(readShift(key)).toBeNull();
});

test("без постоянного хранилища смена переживает обновление вкладки", () => {
  vi.stubGlobal("localStorage", undefined);
  writeShift(key, "20");
  expect(readShift(key)).toBe("20");
  writeShift(key);
  expect(readShift(key)).toBeNull();
});

test("при переполнении хранилища после перезагрузки виден самый новый ход", () => {
  writeShift(key, "21");
  vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
  writeShift(key, "20");
  expect(readShift(key)).toBe("20");
});

test("отключённые браузером хранилища не прерывают игру", () => {
  vi.stubGlobal("localStorage", undefined);
  vi.stubGlobal("sessionStorage", undefined);
  writeShift(key, "20");
  expect(readShift(key)).toBeNull();
});
