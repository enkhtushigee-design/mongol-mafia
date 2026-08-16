"use client";

import { useState } from "react";
import type { PrivateRoomView, PublicRoomView } from "@/lib/game/authorize";
import type { NightGroupPhase } from "@/lib/game/types";
import { TargetPicker } from "./TargetPicker";
import { Timer } from "./Timer";

const GROUP_META: Record<NightGroupPhase, { title: string; question: string; emoji: string; selfLabel: string }> = {
  HULGAICH: { title: "ХУЛГАЙЧ СЭРЭЭРЭЙ", question: "Хэнийг алах вэ?", emoji: "🔴", selfLabel: "ХУЛГАЙЧ" },
  DOCTOR: { title: "ЭМЧ СЭРЭЭРЭЙ", question: "Хэнийг эмчлэх вэ?", emoji: "🩺", selfLabel: "ЭМЧ" },
  POLICE: { title: "ЦАГДАА СЭРЭЭРЭЙ", question: "Хэнийг шалгах вэ?", emoji: "👮", selfLabel: "ЦАГДАА" },
};

export function NightGroupPanel({
  group,
  publicView,
  privateView,
  secondsLeft,
  busy,
  onSelect,
  onConfirm,
}: {
  group: NightGroupPhase;
  publicView: PublicRoomView;
  privateView: PrivateRoomView;
  secondsLeft: number | null;
  busy: boolean;
  onSelect: (targetId: string) => void;
  onConfirm: () => void;
}) {
  const meta = GROUP_META[group];
  const awake = privateView.awakeGroup;
  const [localTarget, setLocalTarget] = useState<string | null>(awake?.myTarget ?? null);

  const myTarget = awake?.myTarget ?? localTarget;
  const targetName = publicView.players.find((p) => p.id === myTarget)?.displayName;

  return (
    <div className="flex-1 flex flex-col gap-6 px-6 py-8 fade-in-up">
      <div className="text-center flex flex-col items-center gap-2">
        <div className="text-5xl">{meta.emoji}</div>
        <h1 className="text-2xl font-bold">{meta.title}</h1>
        <p className="text-muted">{meta.question}</p>
        <Timer seconds={secondsLeft} />
      </div>

      {awake && awake.conflict && (
        <div className="mafia-card !border-[var(--danger)] px-4 py-3 text-center">
          <p className="font-bold text-[var(--danger)]">⚠️ СОНГОЛТ ЗӨРЖ БАЙНА</p>
          <p className="text-sm text-muted mt-1">Бүх {meta.selfLabel} нэг хүнийг сонгох ёстой.</p>
        </div>
      )}

      {awake && awake.members.length > 1 && (
        <div className="mafia-card px-4 py-3">
          <p className="text-xs text-muted mb-2 uppercase tracking-wide">{meta.selfLabel}:</p>
          <ul className="flex flex-col gap-1.5">
            {awake.members.map((m) => {
              const name = publicView.players.find((p) => p.id === m.targetPlayerId)?.displayName;
              return (
                <li key={m.playerId} className="flex items-center justify-between text-sm">
                  <span>
                    {m.displayName}
                    {m.isJoker && <span className="text-[var(--gold)]"> (Joker)</span>}
                  </span>
                  <span className={m.confirmed ? "text-[var(--good)]" : "text-muted"}>
                    {m.targetPlayerId ? `→ ${name ?? "?"} ${m.confirmed ? "✓" : "⏳"}` : "⏳"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex-1 flex flex-col gap-4">
        {myTarget && !awake?.myConfirmed && (
          <p className="text-center text-sm text-muted">
            Та <span className="text-foreground font-semibold">{targetName}</span>-г сонголоо.
          </p>
        )}
        <TargetPicker
          players={publicView.players}
          excludeIds={group === "DOCTOR" ? [] : [privateView.playerId]}
          selectedId={myTarget}
          disabled={busy || awake?.myConfirmed}
          onSelect={(id) => {
            setLocalTarget(id);
            onSelect(id);
          }}
        />
      </div>

      <button
        onClick={onConfirm}
        disabled={busy || !myTarget || awake?.myConfirmed}
        className="btn-primary text-lg"
      >
        {awake?.myConfirmed ? "БАТАЛГААЖСАН ✓" : "БАТАЛГААЖУУЛАХ"}
      </button>
    </div>
  );
}
