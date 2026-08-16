// All player-facing text lives here in Mongolian Cyrillic.
// Technical identifiers stay in English (see types.ts).

export const ROLE_LABELS: Record<string, string> = {
  HULGAICH: "Хулгайч",
  POLICE: "Цагдаа",
  DOCTOR: "Эмч",
  CITIZEN: "Энгийн иргэн",
  JOKER: "Joker",
};

export const ROLE_EMOJI: Record<string, string> = {
  HULGAICH: "🔴",
  POLICE: "👮",
  DOCTOR: "🩺",
  CITIZEN: "👤",
  JOKER: "🃏",
};

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  HULGAICH: "Таны зорилго бол хотын хүмүүсийг устгаж, эцэст нь давуу байдал олж авах.",
  POLICE: "Таны зорилго бол шөнө болгон нэг хүнийг шалгаж, Хулгайчийг илрүүлэх явдал юм.",
  DOCTOR: "Таны зорилго бол шөнө болгон нэг хүнийг Хулгайчаас хамгаалах явдал юм.",
  CITIZEN: "Таны зорилго бол хотынхонтой хамтран Хулгайч нарыг илрүүлж, тоглоомоос хасах явдал юм.",
  JOKER: "Таны зорилго бол өдрийн санал хураалтаар тоглоомоос хасагдах явдал юм.",
};

export const JOKER_GROUP_LABELS: Record<string, string> = {
  HULGAICH: "ХУЛГАЙЧ",
  DOCTOR: "ЭМЧ",
  POLICE: "ЦАГДАА",
  SLEEP: "УНТАХ",
};

export const NIGHT_SEQUENCE_LINES = {
  cityToSleep: "ХОТ УНТААРАЙ",
  hulgaichWake: "ХУЛГАЙЧ СЭРЭЭРЭЙ",
  hulgaichSleep: "ХУЛГАЙЧ УНТААРАЙ",
  doctorWake: "ЭМЧ СЭРЭЭРЭЙ",
  doctorSleep: "ЭМЧ УНТААРАЙ",
  policeWake: "ЦАГДАА СЭРЭЭРЭЙ",
  policeSleep: "ЦАГДАА УНТААРАЙ",
  cityWake: "ХОТ СЭРЭЭРЭЙ",
};

export const ROOM_STATUS_LABELS: Record<string, string> = {
  LOBBY: "Хүлээж байна",
  IN_PROGRESS: "Тоглож байна",
  GAME_OVER: "Дууссан",
};

export const WINNER_LABELS: Record<string, string> = {
  TOWN: "ХОТ",
  HULGAICH: "ХУЛГАЙЧ НАР",
  JOKER: "JOKER",
};
