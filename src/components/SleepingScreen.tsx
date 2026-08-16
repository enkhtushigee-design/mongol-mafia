export function SleepingScreen({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center fade-in-up">
      <div className="text-6xl">🌙</div>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted max-w-xs">{subtitle ?? "Нүдээ аниад дараагийн зааврыг хүлээнэ үү."}</p>
    </div>
  );
}
