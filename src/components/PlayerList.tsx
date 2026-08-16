import type { PublicPlayerView } from "@/lib/game/authorize";
import { ROLE_EMOJI, ROLE_LABELS } from "@/lib/game/constants";

export function PlayerList({
  players,
  showReady,
  showRoles,
  youId,
}: {
  players: PublicPlayerView[];
  showReady?: boolean;
  showRoles?: boolean;
  youId?: string | null;
}) {
  return (
    <ul className="flex flex-col gap-2 w-full">
      {players.map((p) => {
        const finalRole = p.finalRole ?? p.revealedRole;
        return (
          <li
            key={p.id}
            className={`mafia-card flex items-center justify-between px-4 py-3 ${!p.isAlive ? "opacity-50" : ""}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${p.connected ? "bg-[var(--good)]" : "bg-[var(--muted-2)]"}`}
              />
              <span className="truncate font-medium">
                {p.displayName}
                {p.id === youId && <span className="text-muted text-sm"> (Та)</span>}
              </span>
              {!p.isAlive && <span className="text-sm shrink-0">💀</span>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {showRoles && finalRole && (
                <span className="chip">
                  {ROLE_EMOJI[finalRole]} {ROLE_LABELS[finalRole]}
                </span>
              )}
              {showReady && p.isAlive && (
                <span className={`chip ${p.isReady ? "!text-[var(--good)] !border-[var(--good)]" : ""}`}>
                  {p.isReady ? "БЭЛЭН" : "Хүлээж байна"}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
