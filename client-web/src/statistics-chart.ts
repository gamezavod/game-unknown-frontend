import type { MetricId } from "./statistics-data";

const plots = import.meta.glob<string>("./statistics-plots/*.svg", { query: "?raw", import: "default" });
const themes = ["day", "night"] as const;
const artworkPoints = /data-stat-point="(\d+) ([\d.-]+) ([\d.-]+)"/g;

function moveSelection(svg: string, day: number, first: boolean) {
  const points = [...svg.matchAll(artworkPoints)];
  const active = points.find(([, number]) => Number(number) === day);
  const last = points.find(([, number]) => Number(number) === 7);
  if (!active || !last) return svg;
  const shift = Number(active[2]) - Number(last[2]);
  return svg
    .replace('data-stat-guide=""', first ? 'display="none"' : `transform="translate(${shift} 0)"`)
    .replace(/data-stat-line=""/g, first ? 'display="none"' : "")
    .replace(artworkPoints, (_, number: string, x: string, y: string) => {
      const point = Number(number);
      if (first && point !== 1) return 'display="none"';
      const scale = point === day ? 2 : point === 7 ? 0.5 : 1;
      if (scale === 1) return "";
      return `transform="translate(${x} ${y}) scale(${scale}) translate(${-Number(x)} ${-Number(y)})"`;
    });
}

export async function renderStatisticsPlot(target: HTMLElement, metric: MetricId, day: number, first: boolean) {
  const asset = first && metric === "population" ? "population-first"
    : !first && metric === "energy" && day === 4 ? "energy-four" : metric;
  const pictures = await Promise.all(themes.map(async theme => {
    const load = plots[`./statistics-plots/${asset}-${theme}.svg`];
    if (!load) return "";
    const svg = await load();
    const picture = (first || day !== 7) && asset === metric ? moveSelection(svg, day, first) : svg;
    return picture.replace("<svg ", `<svg class="statistics-art--${theme}" preserveAspectRatio="none" `);
  }));
  if (target.isConnected) target.innerHTML = pictures.join("");
}
