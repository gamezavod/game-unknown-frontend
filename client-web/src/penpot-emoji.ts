/** Растровые экспорты иконок рабочих смен из Penpot. */
export const match3Icons = {
  "backpack": `${import.meta.env.BASE_URL}ui/penpot-match3/backpack.png`,
  "worker": `${import.meta.env.BASE_URL}ui/penpot-match3/worker.png`,
  "win": `${import.meta.env.BASE_URL}ui/penpot-match3/win.png`,
  "basket": `${import.meta.env.BASE_URL}ui/penpot-match3/basket.png`,
  "box": `${import.meta.env.BASE_URL}ui/penpot-match3/box.png`,
  "resultTree": `${import.meta.env.BASE_URL}ui/penpot-match3/result-tree.png`,
  "amphora": `${import.meta.env.BASE_URL}ui/penpot-match3/amphora.png`,
  "woodStock": `${import.meta.env.BASE_URL}ui/penpot-match3/wood-stock.png`,
  "waterDrop": `${import.meta.env.BASE_URL}ui/penpot-flood/drop.png`,
  "island": `${import.meta.env.BASE_URL}ui/penpot-flood/island.png`,
  "hint": `${import.meta.env.BASE_URL}ui/penpot-match3/hint-emoji.png`,
  "energy": `${import.meta.env.BASE_URL}ui/penpot-match3/lightning-emoji.png`,
  "rulesApples": `${import.meta.env.BASE_URL}ui/penpot-match3/rules-apples.png`,
} as const;
export type Match3IconName = keyof typeof match3Icons;
