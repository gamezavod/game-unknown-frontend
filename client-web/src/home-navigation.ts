import { mountSettlement } from "./settlement";
import { mountLiveSettlement, type SettlementMap } from "./settlement-live";
import { demoSections } from "./island-api";
import { mountTechnology } from "./technology";
import { mountStatistics } from "./statistics";
import type { ShiftId } from "./match3";
import { syncBrowserTheme } from "./theme";

export function mountHomeNavigation(openShift: (id: ShiftId, buildingId?: string) => void, map: SettlementMap) {
  const game = document.getElementById("home-game")!;
  const settlementRoot = document.getElementById("settlement")!;
  const technologyRoot = document.getElementById("technology")!;
  const statisticsRoot = document.getElementById("statistics")!;
  const buttons = document.querySelectorAll<HTMLButtonElement>(".home-nav [data-home-tab]");
  const openSection = (section: string) => document.querySelector<HTMLButtonElement>(`[data-home-tab="${section}"]`)!.click();
  const onIsland = () => openSection("game");
  const startShift = (id: ShiftId, buildingId?: string) => {
    onIsland();
    openShift(id, buildingId);
  };
  const settlement = demoSections()
    ? { ...mountSettlement(settlementRoot, { onIsland, openShift: startShift }), close: () => {} }
    : mountLiveSettlement(settlementRoot, { onIsland, openShift: startShift, map });
  const technology = mountTechnology(technologyRoot);
  const statistics = mountStatistics(statisticsRoot, openSection, map.cells);

  for (const button of buttons) {
    const name = button.dataset.homeTab;
    button.addEventListener("click", () => {
      if (button.hasAttribute("aria-current")) {
        if (name === "settlement") settlement.open();
        if (name === "technology") technology.open();
        if (name === "stats") statistics.open();
        return;
      }
      const onIsland = name === "game";
      const inSettlement = name === "settlement";
      const inTechnology = name === "technology";
      const inStatistics = name === "stats";
      for (const tab of buttons) tab.removeAttribute("aria-current");
      button.setAttribute("aria-current", "page");
      game.hidden = !onIsland;
      settlementRoot.hidden = !inSettlement;
      technologyRoot.hidden = !inTechnology;
      statisticsRoot.hidden = !inStatistics;
      document.body.classList.toggle("home-section-open", !onIsland);
      document.body.classList.toggle("settlement-open", inSettlement);
      document.body.classList.toggle("technology-open", inTechnology);
      document.body.classList.toggle("statistics-open", inStatistics);
      syncBrowserTheme();

      if (inTechnology) technology.open();
      else technology.close();
      if (inSettlement) settlement.open();
      else settlement.close();
      if (inStatistics) statistics.open();
      else statistics.close();
    });
  }
}
