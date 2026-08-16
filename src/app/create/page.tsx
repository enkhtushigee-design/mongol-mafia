"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiPost, ApiError } from "@/lib/api/client";
import { rememberPlayer } from "@/lib/roomStorage";

export default function CreateGamePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Нэрээ оруулна уу.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiPost<{ code: string; you: string }>("/api/rooms", { displayName: trimmed });
      rememberPlayer(res.code, res.you, trimmed);
      router.push(`/room/${res.code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Алдаа гарлаа. Дахин оролдоно уу.");
      setLoading(false);
    }
  }

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 py-12 gap-8">
      <div className="text-center fade-in-up">
        <div className="text-5xl mb-3">🎭</div>
        <h1 className="text-2xl font-bold">Тоглоом үүсгэх</h1>
        <p className="text-muted mt-1">Нэрээ оруулна уу</p>
      </div>

      <div className="w-full max-w-sm flex flex-col gap-4 fade-in-up">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          maxLength={24}
          placeholder="Энхтүшиг"
          className="mafia-card px-5 py-4 text-lg text-center outline-none focus:border-[var(--accent)] border border-transparent transition-colors"
        />
        {error && <p className="text-[var(--danger)] text-sm text-center">{error}</p>}
        <button onClick={handleCreate} disabled={loading} className="btn-primary text-lg">
          {loading ? "Үүсгэж байна..." : "ҮРГЭЛЖЛҮҮЛЭХ"}
        </button>
      </div>
    </main>
  );
}
