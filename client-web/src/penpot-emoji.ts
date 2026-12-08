/** Растровые экспорты иконок рабочих смен из Penpot. */
export const match3Icons = {
  "backpack": "/ui/penpot-match3/backpack.png",
  "worker": "/ui/penpot-match3/worker.png",
  "win": "/ui/penpot-match3/win.png",
  "basket": "/ui/penpot-match3/basket.png",
  "box": "/ui/penpot-match3/box.png",
  "resultTree": "/ui/penpot-match3/result-tree.png",
  "amphora": "/ui/penpot-match3/amphora.png",
  "woodStock": "/ui/penpot-match3/wood-stock.png",
  "waterDrop": "/ui/penpot-flood/drop.png",
  "island": "/ui/penpot-flood/island.png",
  "hint": "/ui/penpot-match3/hint-emoji.png",
  "energy": "/ui/penpot-match3/lightning-emoji.png",
  "rulesApples": "/ui/penpot-match3/rules-apples.png",
} as const;
export type Match3IconName = keyof typeof match3Icons;
