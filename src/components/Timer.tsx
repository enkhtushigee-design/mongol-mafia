export function Timer({ seconds }: { seconds: number | null }) {
  if (seconds === null) return null;
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  const urgent = seconds <= 10;
  return (
    <div
      className={`font-mono text-4xl font-bold tabular-nums ${urgent ? "text-[var(--danger)] animate-pulse" : "text-foreground"}`}
    >
      {m}:{s}
    </div>
  );
}
