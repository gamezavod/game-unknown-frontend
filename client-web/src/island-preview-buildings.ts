import type { StructureType } from "./map-data";

// Координаты относительно центра клетки. На маленьком острове здание занимает
// всего несколько пикселей, поэтому силуэт и крупные цветовые пятна важнее деталей.
type Layer = readonly [color: string, path: string];
const plaster = "#fff0c9", timber = "#743b28", oak = "#be6c32", gold = "#ffcd49";
const red = "#d63529", ridge = "#922335", slate = "#354555", iron = "#73889a";
const stone = "#d3dcd6", water = "#219dda", jade = "#047351", mint = "#68d893";

export const previewBuildings: Record<StructureType, readonly Layer[]> = {
  townHall: [
    [plaster, "M-8 0V-8L-3 -13L8 -9V0L1 2Z"],
    [timber, "M1 2V-7L8 -9V0ZM-5 1V-4H-2V1Z"],
    [ridge, "M-9 -7L-4 -14L4 -15L9 -8L1 -6L-4 -11Z"],
    [red, "M-4 -14L4 -15L9 -8L1 -6Z"],
    [plaster, "M0 -10V-16H5V-11Z"],
    [red, "M-1 -15L2 -20L6 -15Z"],
    [gold, "M-5 -8H-2V-5H-5Z"],
  ],
  home: [
    [plaster, "M-6 0V-6L-2 -11L6 -9V0L1 2Z"],
    [timber, "M-4 0V-4H-1V1ZM1 2V-5L6 -7V0Z"],
    [ridge, "M-8 -6L-3 -12L4 -11L8 -6L1 -4L-3 -9L-6 -5Z"],
    [red, "M-3 -12L4 -11L8 -6L1 -4Z"],
  ],
  lumbermill: [
    [timber, "M-7 -1V-8H6V0ZM-1 1L7 -2V-7L-1 -4Z"],
    [oak, "M-9 -7L-5 -13L1 -12L5 -6L-2 -5Z"],
    [timber, "M-9 -7L-5 -13L-2 -5Z"],
    [stone, "M1 -6L2 -10L6 -11L9 -8L8 -4L4 -3Z"],
    [slate, "M4 -8H6V-6H4Z"],
    [gold, "M-8 -1L-6 -4L-3 -3L-4 1ZM-3 0L-1 -3L2 -2L1 2Z"],
  ],
  farm: [
    [oak, "M-9 -3L-2 -7L9 -3L1 3Z"],
    [gold, "M-8 -3L0 -6L2 -5L-5 -2ZM-4 -1L4 -5L6 -4L-1 0ZM0 1L7 -3L9 -2L2 2Z"],
    [plaster, "M-7 -3V-10L-3 -13L1 -10V-4Z"],
    [oak, "M-1 -4V-10H2V-5Z"],
    [red, "M-8 -9L-4 -14L0 -13L3 -9Z"],
    [timber, "M-6 -4V-8H-3V-4Z"],
  ],
  warehouse: [
    [oak, "M-8 0V-7H8V0L1 2Z"],
    [timber, "M-6 0V-5H-1V1ZM1 2V-6L8 -8V0Z"],
    [slate, "M-9 -6L-6 -11L4 -12L9 -7L1 -5Z"],
    [iron, "M-9 -6L-6 -11L-2 -11L1 -5Z"],
    [gold, "M3 0V-4H7V0Z"],
  ],
  residence: [
    [plaster, "M-8 0V-10H8V0L1 2Z"],
    [oak, "M1 2V-10H8V0Z"],
    [ridge, "M-9 -9L-6 -15H5L9 -10L1 -8Z"],
    [red, "M-9 -9L-6 -15H-2L1 -8Z"],
    [slate, "M-6 -7H-4V-5H-6ZM-2 -7H0V-5H-2ZM-5 1V-3H-2V1Z"],
    [gold, "M3 -7H6V-5H3ZM3 -3H6V-1H3Z"],
  ],
  quarry: [
    [slate, "M-9 -1L-5 -8L2 -12L8 -6L9 0L1 2Z"],
    [stone, "M-8 -5L-3 -10L2 -12L1 -5ZM-5 -3L6 -6L8 -3L-3 0Z"],
    [iron, "M1 -5L2 -12L8 -6L5 -5ZM-3 0L8 -3L9 0L1 2Z"],
  ],
  mine: [
    [iron, "M-9 0L-6 -10L1 -15L7 -11L9 0L0 2Z"],
    [slate, "M-1 -7L1 -15L7 -11L9 0L1 2Z"],
    [timber, "M-7 0V-8H4V1Z"],
    ["#15242a", "M-5 0V-6H1V1Z"],
    [gold, "M-8 -9H5V-6H-8Z"],
  ],
  waterworks: [
    [slate, "M-6 1L-4 -10H-1L-3 1ZM2 1L1 -10H4L6 1Z"],
    [water, "M-6 -12H6V-6L0 -4L-6 -6Z"],
    ["#125282", "M1 -12H6V-6L1 -4Z"],
    [plaster, "M-7 -12L0 -17L7 -12L0 -10Z"],
    [iron, "M0 -17L7 -12L0 -10Z"],
  ],
  coal: [
    [slate, "M-7 0V-16H-3V-8H1V-19H5V-9H8V0L1 2Z"],
    [red, "M-7 -14H-3V-11H-7ZM1 -17H5V-14H1Z"],
    [iron, "M-8 0V-8L-2 -11V-8L3 -11V1Z"],
    [gold, "M-6 -5H0V-2H-6Z"],
  ],
  wind: [
    [slate, "M-3 1L-1 -12H1L3 1Z"],
    ["#b4cbd3", "M-1 -11L-3 -20H0L1 -12L9 -9L8 -6L0 -10L-6 -4L-8 -6Z"],
    ["#ffffff", "M0 -11L-3 -20H-1ZM0 -11L9 -9L8 -7ZM0 -11L-6 -4L-8 -6Z"],
    [red, "M-3 -20H0V-18H-2.5ZM7 -10L9 -9L8 -6L6 -7ZM-8 -6L-6 -7.5L-4.5 -6L-6 -4Z"],
    [red, "M-2 -13H2V-9H-2Z"],
  ],
  solar: [
    [slate, "M-5 1V-6H-2V1ZM3 1V-6H6V1Z"],
    ["#223e96", "M-9 -3L-5 -13L9 -11L5 -1Z"],
    ["#89dcff", "M-7 -9L7 -7L6 -5L-8 -7ZM1 -12H3L-1 -2H-3Z"],
  ],
  battery: [
    [slate, "M-6 0V-12H-3V-15H3V-12H6V0L0 2Z"],
    [jade, "M-5 0V-10H3V1Z"],
    [gold, "M0 -10L-4 -4H-1L-2 1L2 -6H0Z"],
  ],
  hydro: [
    [slate, "M-9 -1V-10L9 -8V1L0 2Z"],
    [stone, "M-9 -9L-6 -13L9 -11V-7ZM-9 0V-9H-6V-1ZM6 0V-8H9V1Z"],
    [water, "M-5 -7L-1 -6L-3 3H-8ZM1 -6H5L7 3H1Z"],
    ["#9ef3ff", "M-8 1L7 2L6 4L-7 3Z"],
  ],
  recycling: [
    [jade, "M-8 0V-9L-2 -14L4 -12L8 -8V0Z"],
    [mint, "M-8 -9L-2 -14L4 -12L-2 -6Z"],
    [plaster, "M-6 -1V-5H-2V-1Z"],
    [slate, "M2 1V-7H8V0Z"],
    [mint, "M1 -7H9V-4H1Z"],
  ],
  park: [
    [timber, "M-5 1V-8H-3V1ZM3 1V-6H5V1Z"],
    [jade, "M-9 -7L-6 -14L-1 -13L2 -7L-1 -4L-7 -4Z"],
    [mint, "M0 -6L2 -10L7 -9L9 -5L6 -2L1 -3Z"],
    [plaster, "M-6 2L-1 -2L2 -1L0 3Z"],
  ],
};

const shapes = new Map<string, Path2D>();

export function drawPreviewBuilding(ctx: CanvasRenderingContext2D, type: StructureType) {
  for (const [color, path] of previewBuildings[type]) {
    let shape = shapes.get(path);
    if (!shape) {
      shape = new Path2D(path);
      shapes.set(path, shape);
    }
    ctx.fillStyle = color;
    ctx.fill(shape);
  }
}
