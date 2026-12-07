/**
 * Ограниченная палитра pixel-art офиса.
 * Каждый материал — 3-5 оттенков (тень → основной → блик), контур тёмно-фиолетовый,
 * как у спрайтов майнеров (info/Legendary.png) и в стиле RollerCoin.
 */
export const PX = {
  // Контур и тени
  outline: "#1a1420",
  shadow: "rgba(10,6,14,0.38)",
  shadowSoft: "rgba(10,6,14,0.2)",

  // Дерево (стол, тумба)
  wood0: "#3a2216",
  wood1: "#55331f",
  wood2: "#734828",
  wood3: "#93623a",
  wood4: "#b5824f",
  wood5: "#d4a46a",

  // Тёмный пластик / металл (монитор, корпус ПК, клавиатура)
  metal0: "#171a26",
  metal1: "#232838",
  metal2: "#323a50",
  metal3: "#48526e",
  metal4: "#67728f",
  metal5: "#97a3bf",

  // Экран
  screen0: "#06110d",
  screen1: "#0f2a1f",
  screen2: "#164232",
  green1: "#1e8a4c",
  green2: "#3fe07c",
  green3: "#b8ffd0",
  amber: "#f5b041",
  red: "#ef4444",
  redDim: "#5c1a22",
  cyan: "#38d9f5",
  purple: "#a066ff",
  pink: "#ff4fd8",

  // Кожа и волосы персонажа
  skin0: "#8a4b38",
  skin1: "#c27a5a",
  skin2: "#e8a882",
  hair0: "#24130d",
  hair1: "#43261a",
  hair2: "#6b3f27",

  // Худи (фирменный зелёный OVK)
  hoodie0: "#123d24",
  hoodie1: "#1b6236",
  hoodie2: "#278a4a",
  hoodie3: "#45b86a",

  // Кресло
  chair0: "#141219",
  chair1: "#221f2b",
  chair2: "#353141",
  chair3: "#4d475e",
  accent0: "#8c1a2a",
  accent1: "#d43a4e",

  // Керамика, бумага, кофе
  white0: "#a59fb8",
  white1: "#d9d4e6",
  white2: "#ffffff",
  coffee: "#3b2416",
  paper0: "#bfb59b",
  paper1: "#efe8d2",
  ink: "#7f9cc0",

  // Растение и горшок
  leaf0: "#173d24",
  leaf1: "#25663a",
  leaf2: "#3f9a48",
  leaf3: "#7fd05a",
  clay0: "#5e2618",
  clay1: "#9a4428",
  clay2: "#cf6a3a",

  // Золото (ручки, монета)
  gold0: "#7a4e10",
  gold1: "#c9921d",
  gold2: "#ffd84d",

  // Картон
  card0: "#6b4a2a",
  card1: "#9c7344",
  card2: "#c49a62",

  // Пол (доски)
  floor0: "#4a3124",
  floor1: "#5f4131",
  floor2: "#73523f",
  floor3: "#86644e",
  floor4: "#9a7860",
} as const;

/** Цикл RGB-подсветки корпуса ПК */
export const RGB_CYCLE = [PX.cyan, PX.purple, PX.pink, PX.green2] as const;
