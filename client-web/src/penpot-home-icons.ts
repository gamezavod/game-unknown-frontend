import { penpotVectors } from "./penpot-vectors";

/** Иконки и графика главного экрана из Penpot. */
export const penpotHomeIcons = {
  ...penpotVectors,
  launcher: "/ui/penpot-match3/launcher.png",
  wave: "/ui/penpot-flood/wave.png",
} as const;

export const penpotResourceIcons = new Map(["wood", "food", "stone", "iron"].map(name =>
  [name, `/ui/penpot-home/${name}`]));
