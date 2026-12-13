import { penpotVectors } from "./penpot-vectors";

/** Иконки и графика главного экрана из Penpot. */
export const penpotHomeIcons = {
  ...penpotVectors,
  launcher: `${import.meta.env.BASE_URL}ui/penpot-match3/launcher.png`,
  wave: `${import.meta.env.BASE_URL}ui/penpot-flood/wave.png`,
} as const;

export const penpotResourceIcons = new Map(["wood", "food", "stone", "iron"].map(name =>
  [name, `${import.meta.env.BASE_URL}ui/penpot-home/${name}`]));
