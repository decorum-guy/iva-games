import { useEffect, useState } from "react";
import type { Language, Room, User } from "./types";
import { GameArt, useLanguage } from "./ui";
import "./room-stage.css";

type Pair = [string, string];
const themes: Record<string, { roster: Pair; heading: Pair; start: Pair }> = {
  revel: { roster: ["Оркестры", "Bands"], heading: ["Перед карнавалом", "Before the parade"], start: ["Начать карнавал", "Start parade"] },
  helion: { roster: ["Компании", "Companies"], heading: ["На орбите", "In orbit"], start: ["Начать смену", "Start shift"] },
  "gold-vein": { roster: ["Бурильщики", "Drillers"], heading: ["Перед спуском", "At the lift"], start: ["Начать смену", "Start shift"] },
  "nightline": { roster: ["Компании", "Companies"], heading: ["Ночная смена", "Night shift"], start: ["Отправить поезда", "Dispatch trains"] },
  "hungry-house": { roster: ["Гости", "Guests"], heading: ["На пороге дома", "At the doorstep"], start: ["Войти в дом", "Enter the house"] },
  "carry-on": { roster: ["Пассажиры", "Passengers"], heading: ["Посадка открыта", "Now boarding"], start: ["Начать посадку", "Start boarding"] },
  "first-line": { roster: ["Соседи", "Neighbours"], heading: ["На побережье", "At the seafront"], start: ["Открыть сезон", "Open the season"] },
  "on-air": { roster: ["Ведущие", "Hosts"], heading: ["В студии", "In the studio"], start: ["Выйти в эфир", "Go live"] },
  "fine-print": { roster: ["Партнёры", "Partners"], heading: ["За столом переговоров", "At the negotiating table"], start: ["Начать переговоры", "Begin talks"] },
  "moon-heist": { roster:["Мышки","Mice"],heading:["Ночная крыша","Rooftop"],start:["Ловить звёзды","Catch stars"] },
  "dragon-by-the-yard": { roster:["Драконы","Dragons"],heading:["Мастерская","Workshop"],start:["Кроить","Cut"] },
  "catapult-cats": { roster:["Спасатели","Rescuers"],heading:["Бельевой двор","Courtyard"],start:["Спасать котов","Save cats"] },
  "bubble-loot": { roster: ["Водолазы", "Divers"], heading: ["Ломбард на поплавках", "The floating pawnshop"], start: ["В рейс", "Set sail"] },
  valet: { roster: ["Парковщики", "Valets"], heading: ["У отеля «Ривьера»", "At Hôtel Riviera"], start: ["На парковку", "To the car park"] },
  "walking-crowns": { roster: ["Короли", "Kings"], heading: ["В долине", "In the valley"], start: ["Открыть праздник", "Start the festival"] },
  "monster-view": { roster: ["Отельеры", "Hoteliers"], heading: ["У фонтана", "By the fountain"], start: ["На прогулку", "Take a walk"] },
  "grand-hotel": { roster: ["Постояльцы", "Guests"], heading: ["У стойки регистрации", "At reception"], start: ["Открыть отель", "Open the hotel"] },
  "district": { roster: ["Строители", "Builders"], heading: ["План острова", "Island plan"], start: ["Начать строительство", "Start building"] },
  "forpost": { roster: ["Отряды", "Squads"], heading: ["Сбор отрядов", "Squad briefing"], start: ["Начать операцию", "Start operation"] },
};
export const roomTheme = (id: string) => themes[id];

export function RoomCountdown({ duration, gameId, refresh }: {
  duration: number; gameId: string; refresh: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [left, setLeft] = useState(duration);
  useEffect(() => {
    const end = performance.now() + duration;
    const timer = setInterval(() => {
      const ms = end - performance.now();
      setLeft(ms);
      if (ms <= 0) {
        clearInterval(timer);
        void refresh().catch(() => {}); // Normal room polling also resumes after a disconnect.
      }
    }, 100);
    return () => clearInterval(timer);
  }, [duration, refresh]);
  return <section className="room-countdown" data-stage={gameId}>
    <GameArt kind={gameId} />
    <h2>{t("Реванш", "Rematch")}</h2>
    <strong role="status">{left > 0 ? Math.ceil(left / 1000) : t("Начинаем…", "Starting…")}</strong>
  </section>;
}

export function RematchActions({ room, user, lang, busy, vote, edit }: {
  room: Room; user: User; lang: Language; busy: boolean; vote: () => Promise<boolean>; edit: () => void;
}) {
  const t = (ru: string, en: string) => lang === "ru" ? ru : en;
  const votes = room.rematchSeats ?? [];
  const remaining = room.members.filter(m => m.controller.kind === "human" && !votes.includes(m.seatIndex));
  const pending = room.state !== "finished";
  const waiting = !remaining.some(m => m.playerId === user.playerId);
  return <div className="room-replay">
    {waiting ? <span role="status">{remaining.length === 1
      ? t("Ждём подтверждения от другого игрока", "Waiting for the other player")
      : t("Ждём подтверждения от других игроков", "Waiting for the other players") + " · " + remaining.length}</span>
      : <button disabled={pending || busy} data-choice="1" onClick={() => void vote()}>
        {pending && room.gameId !== "shift" ? t("Сверяем результат…", "Checking result…") : votes.length
          ? t("Подтвердить реванш", "Accept rematch") : t("Реванш", "Rematch")}
      </button>}
    {room.hostPlayerId === user.playerId && <button className="room-edit" disabled={pending || busy} onClick={edit}>
      {room.gameId === "test-bench" ? t("Новый кубок", "New cup") : t("Изменить комнату", "Edit room")}
    </button>}
  </div>;
}
