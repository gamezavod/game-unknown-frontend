import { axialToWorld } from "./hex";
import { drawPreviewBuilding } from "./island-preview-buildings";
import { isWaterTerrain, mapBounds, type Cell } from "./map-data";
import type { RatingEntry } from "./island-api";

export function previewLeaders(entries: readonly Pick<RatingEntry, "id" | "rank" | "score">[]) {
  return entries.filter(({ rank }) => rank === 1 || rank === 2).sort((a, b) => a.rank - b.rank);
}

/** ГЭС видна на реке, но не добавляет сушу под собой. */
export function previewTiles(cells: readonly Cell[]) {
  return cells.filter(c => c.state === "visible" && !c.flooded && c.type !== "fog" &&
    (!isWaterTerrain(c.type) || (c.type === "river" && c.structureType === "hydro")))
    .sort((a, b) => a.r - b.r || a.q - b.q);
}

export function islandPreview(cells: readonly Cell[]) {
  const visible = previewTiles(cells);
  if (!visible.length) return;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const bounds = mapBounds(visible, 10);
  const width = bounds.width + 10;
  const height = bounds.depth * 0.66 + 27;
  const scale = Math.min(4, 384 / Math.max(width, height));
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  ctx.translate(width / 2 - bounds.centerX, height / 2 + 4 - bounds.centerZ * 0.66);

  const coast = new Path2D();
  const tiles = visible.map(cell => {
    const { x, z } = axialToWorld(cell, 10);
    const y = z * 0.66;
    if (isWaterTerrain(cell.type)) return { cell, x, y };
    coast.moveTo(x, y - 6.6);
    for (let i = 1; i < 6; i++) {
      const angle = i * Math.PI / 3;
      coast.lineTo(x + Math.sin(angle) * 10, y - Math.cos(angle) * 6.6);
    }
    coast.closePath();
    return { cell, x, y };
  });
  ctx.lineJoin = "round";
  const layer = (offset: number, thickness: number, color: string) => {
    ctx.save();
    ctx.translate(0, offset);
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.fill(coast);
    ctx.stroke(coast);
    ctx.restore();
  };
  layer(6, 9, "#26969655");
  layer(4, 6, "#906535");
  layer(2, 6, "#cca057");
  layer(0, 6, "#ffe297");
  layer(-1, 0.7, "#a9bf51");

  const tree = new Path2D("M-5 0L0 -12L5 0L0 2Z");
  const shade = new Path2D("M0 -12L5 0L0 2Z");
  const shadow = new Path2D("M-5 0L0 3L10 1L6 -3Z");
  const paint = (shape: Path2D, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(shape);
  };
  for (const { cell, x, y } of tiles) {
    ctx.save();
    ctx.translate(x, y);
    const structure = cell.structureType ?? cell.building;
    if (structure) {
      paint(shadow, "#53673588");
      drawPreviewBuilding(ctx, structure);
    } else if (cell.type === "forest" || cell.sapling || cell.type === "rock") {
      const rock = cell.type === "rock";
      if (rock) ctx.scale(1.55, 1.1);
      else if (cell.sapling) ctx.scale(0.6, 0.6);
      paint(shadow, "#53673588");
      paint(tree, rock ? "#c5caba" : "#228456");
      paint(shade, rock ? "#768384" : "#115139");
    } else {
      ctx.fillStyle = cell.type === "coast" ? "#f5d783" : "#c3d968";
      ctx.fillRect(-3, -2, 4, 1.5);
    }
    ctx.restore();
  }
  return canvas;
}
