import type { PublicPlayerView } from "@/lib/game/authorize";

export function TargetPicker({
  players,
  excludeIds = [],
  selectedId,
  disabled,
  onSelect,
}: {
  players: PublicPlayerView[];
  excludeIds?: string[];
  selectedId: string | null;
  disabled?: boolean;
  onSelect: (id: string) => void;
}) {
  const candidates = players.filter((p) => p.isAlive && !excludeIds.includes(p.id));
  return (
    <div className="flex flex-col gap-2 w-full">
      {candidates.map((p) => {
        const selected = p.id === selectedId;
        return (
          <button
            key={p.id}
            disabled={disabled}
            onClick={() => onSelect(p.id)}
            className={`mafia-card flex items-center justify-between px-4 py-4 text-left transition-colors ${
              selected ? "!border-[var(--accent)] bg-[var(--accent-soft)]" : ""
            } disabled:opacity-40`}
          >
            <span className="font-medium">{p.displayName}</span>
            {selected && <span className="text-[var(--accent-strong)] text-xl">✓</span>}
          </button>
        );
      })}
    </div>
  );
}
