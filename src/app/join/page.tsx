"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiPost, ApiError } from "@/lib/api/client";
import { rememberPlayer } from "@/lib/roomStorage";

export default function JoinGamePage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    const trimmedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();
    if (!trimmedCode) {
      setError("Өрөөний кодоо оруулна уу.");
      return;
    }
    if (!trimmedName) {
      setError("Нэрээ оруулна уу.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiPost<{ code: string; you: string }>(`/api/rooms/${trimmedCode}/join`, {
        displayName: trimmedName,
      });
      rememberPlayer(res.code, res.you, trimmedName);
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
        <h1 className="text-2xl font-bold">Тоглоомд нэгдэх</h1>
      </div>

      <div className="w-full max-w-sm flex flex-col gap-4 fade-in-up">
        <div>
          <label className="text-muted text-sm ml-1">ӨРӨӨНИЙ КОД</label>
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={6}
            placeholder="K7X9P2"
            className="mafia-card w-full mt-1 px-5 py-4 text-lg text-center tracking-[0.3em] font-bold outline-none focus:border-[var(--accent)] border border-transparent transition-colors uppercase"
          />
        </div>
        <div>
          <label className="text-muted text-sm ml-1">НЭР</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleJoin()}
            maxLength={24}
            placeholder="Бат"
            className="mafia-card w-full mt-1 px-5 py-4 text-lg text-center outline-none focus:border-[var(--accent)] border border-transparent transition-colors"
          />
        </div>
        {error && <p className="text-[var(--danger)] text-sm text-center">{error}</p>}
        <button onClick={handleJoin} disabled={loading} className="btn-primary text-lg mt-2">
          {loading ? "Нэгдэж байна..." : "НЭГДЭХ"}
        </button>
      </div>
    </main>
  );
}
