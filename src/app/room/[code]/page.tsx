"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import { useRoom } from "@/lib/hooks/useRoom";
import { PlayerList } from "@/components/PlayerList";
import { Timer } from "@/components/Timer";
import { TargetPicker } from "@/components/TargetPicker";
import { NightGroupPanel } from "@/components/NightGroupPanel";
import { SleepingScreen } from "@/components/SleepingScreen";
import {
  JOKER_GROUP_LABELS,
  ROLE_DESCRIPTIONS,
  ROLE_EMOJI,
  ROLE_LABELS,
  WINNER_LABELS,
} from "@/lib/game/constants";
import type { JokerGroup, NightGroupPhase } from "@/lib/game/types";

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const room = useRoom(code.toUpperCase());
  const {
    you,
    publicView,
    privateView,
    loading,
    error,
    setError,
    secondsLeft,
    busy,
    setReady,
    selectNightTarget,
    confirmNightAction,
    chooseJokerGroup,
    castVote,
    playAgain,
    leaveRoom,
  } = room;

  async function handleLeaveLobby() {
    try {
      await leaveRoom();
    } catch {
      return; // error is already surfaced via room.error; stay on the page
    }
    router.push("/");
  }

  if (loading) {
    return <CenteredMessage emoji="🎭" title="Холбогдож байна..." />;
  }

  if (error && !publicView) {
    return (
      <CenteredMessage emoji="⚠️" title={error}>
        <button className="btn-secondary mt-4" onClick={() => router.push("/")}>
          НҮҮР ХУУДАС
        </button>
      </CenteredMessage>
    );
  }

  if (!publicView || !privateView || !you) {
    return <CenteredMessage emoji="🎭" title="Холбогдож байна..." />;
  }

  return (
    <div className="flex-1 flex flex-col">
      <TopBar code={publicView.code} playersCount={publicView.players.length} />
      {error && (
        <div className="mx-4 mt-3 mafia-card !border-[var(--danger)] px-4 py-2 text-sm text-center text-[var(--danger)]">
          {error}
          <button className="ml-2 underline" onClick={() => setError(null)}>
            хаах
          </button>
        </div>
      )}
      {privateView.isAlive === false && publicView.phase !== "GAME_OVER" && (
        <div className="mx-4 mt-3 mafia-card px-4 py-2 text-sm text-center text-muted">
          👻 Та тоглоомоос хасагдсан — зөвхөн ажиглаж байна.
        </div>
      )}

      <PhaseRouter
        publicView={publicView}
        privateView={privateView}
        you={you}
        secondsLeft={secondsLeft}
        busy={busy}
        setReady={setReady}
        selectNightTarget={selectNightTarget}
        confirmNightAction={confirmNightAction}
        chooseJokerGroup={chooseJokerGroup}
        castVote={castVote}
        playAgain={playAgain}
        onLeave={() => router.push("/")}
        onLeaveLobby={handleLeaveLobby}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------

function CenteredMessage({
  emoji,
  title,
  children,
}: {
  emoji: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="text-5xl">{emoji}</div>
      <p className="text-lg font-semibold">{title}</p>
      {children}
    </main>
  );
}

function TopBar({ code, playersCount }: { code: string; playersCount: number }) {
  return (
    <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--card-border)]">
      <span className="font-black tracking-tight">МАФИ</span>
      <div className="flex items-center gap-2">
        <span className="chip">👥 {playersCount}</span>
        <span className="chip tracking-widest">{code}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

type RoomHookResult = ReturnType<typeof useRoom>;

type PhaseRouterProps = Pick<
  RoomHookResult,
  | "secondsLeft"
  | "busy"
  | "setReady"
  | "selectNightTarget"
  | "confirmNightAction"
  | "chooseJokerGroup"
  | "castVote"
  | "playAgain"
> & {
  onLeave: () => void;
  onLeaveLobby: () => void | Promise<void>;
  publicView: NonNullable<RoomHookResult["publicView"]>;
  privateView: NonNullable<RoomHookResult["privateView"]>;
  you: string;
};

function PhaseRouter(props: PhaseRouterProps) {
  const { publicView, privateView } = props;

  switch (publicView.phase) {
    case "LOBBY":
      return <LobbyScreen {...props} />;
    case "COUNTDOWN":
      return <CountdownScreen secondsLeft={props.secondsLeft} />;
    case "ROLE_SETUP":
      return <RoleRevealScreen role={privateView.role} />;
    case "JOKER_SETUP":
      return privateView.showJokerSetupPrompt ? (
        <JokerSetupScreen busy={props.busy} onChoose={props.chooseJokerGroup} />
      ) : (
        <CenteredMessage emoji="🃏" title="Тоглоом эхэлж байна..." />
      );
    case "NIGHT_INTRO":
      return <SleepingScreen title="🏙️ ХОТ УНТААРАЙ" />;
    case "HULGAICH_PHASE":
    case "DOCTOR_PHASE":
    case "POLICE_PHASE": {
      const group = publicView.phase.replace("_PHASE", "") as NightGroupPhase;
      const isAwake = privateView.awakeGroup?.phase === group;
      if (isAwake) {
        return (
          <NightGroupPanel
            group={group}
            publicView={publicView}
            privateView={privateView}
            secondsLeft={props.secondsLeft}
            busy={props.busy}
            onSelect={(id) => props.selectNightTarget(group, id)}
            onConfirm={() => props.confirmNightAction(group)}
          />
        );
      }
      return <SleepingScreen title="😴 Хот унтаж байна." />;
    }
    case "MORNING":
      return <MorningScreen publicView={publicView} privateView={privateView} />;
    case "DISCUSSION":
      return <DiscussionScreen secondsLeft={props.secondsLeft} />;
    case "VOTING":
      return (
        <VotingScreen
          publicView={publicView}
          privateView={privateView}
          secondsLeft={props.secondsLeft}
          busy={props.busy}
          onVote={props.castVote}
        />
      );
    case "VOTE_RESULT":
      return <VoteResultScreen publicView={publicView} />;
    case "GAME_OVER":
      return (
        <GameOverScreen
          publicView={publicView}
          you={props.you}
          busy={props.busy}
          onPlayAgain={props.playAgain}
          onLeave={props.onLeave}
        />
      );
    default:
      return <CenteredMessage emoji="🎭" title="Уншиж байна..." />;
  }
}

// ---------------------------------------------------------------------------
// LOBBY
// ---------------------------------------------------------------------------

function LobbyScreen(props: PhaseRouterProps) {
  const { publicView, privateView, you, busy, setReady, onLeaveLobby } = props;
  const me = publicView.players.find((p) => p.id === you);
  const readyCount = publicView.players.filter((p) => p.isReady).length;

  return (
    <main className="flex-1 flex flex-col px-5 py-6 gap-5 fade-in-up">
      <div className="mafia-card px-5 py-4 text-center">
        <p className="text-muted text-sm">ӨРӨӨНИЙ КОД</p>
        <p className="text-3xl font-black tracking-[0.35em] mt-1">{publicView.code}</p>
      </div>

      <div className="flex items-center justify-between">
        <p className="font-semibold">
          ТОГЛОГЧИД{" "}
          <span className="text-muted font-normal">
            {publicView.players.length} / 20 ({readyCount} бэлэн)
          </span>
        </p>
      </div>

      <div className="flex-1 overflow-y-auto">
        <PlayerList players={publicView.players} showReady youId={you} />
      </div>

      {publicView.players.length < 5 && (
        <p className="text-center text-muted text-sm">Наад зах нь 5 тоглогч хэрэгтэй.</p>
      )}

      <button
        onClick={() => setReady(!me?.isReady)}
        disabled={busy}
        className={me?.isReady ? "btn-secondary text-lg" : "btn-primary text-lg"}
      >
        {me?.isReady ? "БЭЛЭН ✓ (цуцлах)" : "БЭЛЭН"}
      </button>
      <button onClick={onLeaveLobby} disabled={busy} className="text-center text-muted text-sm underline">
        Өрөөнөөс гарах
      </button>
      {privateView.role === null && <p className="text-center text-muted-2 text-xs">Хамгийн ихдээ 20 тоглогч.</p>}
    </main>
  );
}

// ---------------------------------------------------------------------------

function CountdownScreen({ secondsLeft }: { secondsLeft: number | null }) {
  const n = secondsLeft ?? 5;
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-4">
      <p className="text-muted text-lg">Тоглоом эхэлж байна</p>
      <div key={n} className="text-8xl font-black text-glow fade-in-up">
        {Math.max(n, 1)}
      </div>
    </main>
  );
}

function RoleRevealScreen({ role }: { role: keyof typeof ROLE_LABELS | null }) {
  if (!role) return <CenteredMessage emoji="🎭" title="Дүрээ хүлээж байна..." />;
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center fade-in-up">
      <p className="text-muted uppercase tracking-widest text-sm">ТАНЫ ДҮР</p>
      <div className="mafia-card px-8 py-10 flex flex-col items-center gap-4 w-full max-w-sm">
        <div className="text-7xl">{ROLE_EMOJI[role]}</div>
        <h1 className="text-3xl font-black">{ROLE_LABELS[role].toUpperCase()}</h1>
        <p className="text-muted leading-relaxed">{ROLE_DESCRIPTIONS[role]}</p>
      </div>
    </main>
  );
}

function JokerSetupScreen({
  busy,
  onChoose,
}: {
  busy: boolean;
  onChoose: (g: JokerGroup) => void;
}) {
  const options: JokerGroup[] = ["HULGAICH", "DOCTOR", "POLICE", "SLEEP"];
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center fade-in-up">
      <div className="text-6xl">🃏</div>
      <div>
        <h1 className="text-2xl font-bold">ТА JOKER</h1>
        <p className="text-muted mt-2 max-w-xs">Шөнө аль бүлэгтэй хамт сэрэхээ сонгоно уу.</p>
      </div>
      <div className="w-full max-w-sm flex flex-col gap-3">
        {options.map((g) => (
          <button key={g} disabled={busy} onClick={() => onChoose(g)} className="btn-secondary text-lg">
            {JOKER_GROUP_LABELS[g]}
          </button>
        ))}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function MorningScreen({
  publicView,
  privateView,
}: {
  publicView: NonNullable<ReturnType<typeof useRoom>["publicView"]>;
  privateView: NonNullable<ReturnType<typeof useRoom>["privateView"]>;
}) {
  const result = publicView.lastNightResult;
  const killedPlayer = result?.killedPlayerId
    ? publicView.players.find((p) => p.id === result.killedPlayerId)
    : null;
  const policeResult = privateView.policeResult;
  const investigatedPlayer = policeResult
    ? publicView.players.find((p) => p.id === policeResult.targetPlayerId)
    : null;

  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center fade-in-up">
      {policeResult && investigatedPlayer && (
        <div className="mafia-card px-6 py-5 max-w-sm w-full !border-[var(--gold)]">
          <p className="text-xs text-muted uppercase tracking-wide mb-1">🔎 ШАЛГАЛТЫН ҮР ДҮН</p>
          <p className="text-lg">
            <span className="font-bold">{investigatedPlayer.displayName}</span> —{" "}
            {policeResult.isHulgaich ? (
              <span className="text-[var(--danger)] font-bold">🔴 ХУЛГАЙЧ</span>
            ) : (
              <span className="text-[var(--good)] font-bold">🟢 ХУЛГАЙЧ БИШ</span>
            )}
          </p>
        </div>
      )}
      <div className="text-6xl">☀️</div>
      <h1 className="text-2xl font-bold">ӨГЛӨӨ БОЛЛОО</h1>
      {result?.killedPlayerId ? (
        <div className="mafia-card px-6 py-5 max-w-sm">
          <p className="text-lg">
            <span className="font-bold">{killedPlayer?.displayName}</span> өчигдөр шөнө нас баржээ.
          </p>
          {result.killedRole && (
            <p className="text-muted mt-2">
              Түүний дүр: {ROLE_EMOJI[result.killedRole]} {ROLE_LABELS[result.killedRole]}
            </p>
          )}
        </div>
      ) : (
        <p className="text-muted max-w-xs">Өчигдөр шөнө хэн ч нас барсангүй.</p>
      )}
    </main>
  );
}

function DiscussionScreen({ secondsLeft }: { secondsLeft: number | null }) {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center fade-in-up">
      <div className="text-5xl">🗣️</div>
      <h1 className="text-2xl font-bold">ХЭЛЭЛЦҮҮЛЭГ</h1>
      <p className="text-muted max-w-xs">Мафи хэн байж болох талаар ярилцана уу.</p>
      <Timer seconds={secondsLeft} />
    </main>
  );
}

function VotingScreen({
  publicView,
  privateView,
  secondsLeft,
  busy,
  onVote,
}: {
  publicView: NonNullable<ReturnType<typeof useRoom>["publicView"]>;
  privateView: NonNullable<ReturnType<typeof useRoom>["privateView"]>;
  secondsLeft: number | null;
  busy: boolean;
  onVote: (id: string) => void;
}) {
  if (!privateView.isAlive) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center fade-in-up">
        <div className="text-5xl">🗳️</div>
        <h1 className="text-xl font-bold">САНАЛ ХУРААЛТ ЯВАГДАЖ БАЙНА</h1>
        <p className="text-muted">Та зөвхөн ажиглаж байна.</p>
        <Timer seconds={secondsLeft} />
      </main>
    );
  }

  if (privateView.myVoteTargetId) {
    const target = publicView.players.find((p) => p.id === privateView.myVoteTargetId);
    return (
      <main className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center fade-in-up">
        <div className="text-5xl">✓</div>
        <h1 className="text-xl font-bold">ТАНЫ САНАЛ БҮРТГЭГДЛЭЭ</h1>
        <p className="text-muted">
          Та <span className="text-foreground font-semibold">{target?.displayName}</span>-д санал өглөө. Бусад
          тоглогчдын саналыг хүлээж байна.
        </p>
        <Timer seconds={secondsLeft} />
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col px-5 py-6 gap-5 fade-in-up">
      <div className="text-center flex flex-col items-center gap-2">
        <div className="text-5xl">🗳️</div>
        <h1 className="text-2xl font-bold">САНАЛ ХУРААЛТ</h1>
        <p className="text-muted">Та хэнийг Хулгайч гэж сэжиглэж байна вэ?</p>
        <Timer seconds={secondsLeft} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <TargetPicker
          players={publicView.players}
          excludeIds={[privateView.playerId]}
          selectedId={null}
          disabled={busy}
          onSelect={onVote}
        />
      </div>
    </main>
  );
}

function VoteResultScreen({
  publicView,
}: {
  publicView: NonNullable<ReturnType<typeof useRoom>["publicView"]>;
}) {
  const result = publicView.lastVoteResult;
  const eliminated = result?.eliminatedPlayerId
    ? publicView.players.find((p) => p.id === result.eliminatedPlayerId)
    : null;
  const tally = Object.entries(result?.tally ?? {}).sort(([, a], [, b]) => b - a);

  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center fade-in-up">
      <div className="text-5xl">📊</div>
      <h1 className="text-2xl font-bold">САНАЛЫН ДҮН</h1>
      <div className="mafia-card px-6 py-4 w-full max-w-sm flex flex-col gap-2">
        {tally.map(([id, count]) => (
          <div key={id} className="flex items-center justify-between">
            <span>{publicView.players.find((p) => p.id === id)?.displayName ?? "?"}</span>
            <span className="font-bold">{count} санал</span>
          </div>
        ))}
        {tally.length === 0 && <p className="text-muted">Санал өгөгдөөгүй.</p>}
      </div>

      {result?.tie ? (
        <div>
          <h2 className="text-xl font-bold">⚖️ САНАЛ ТЭНЦЛЭЭ</h2>
          <p className="text-muted mt-1">Энэ өдөр хэн ч тоглоомоос хасагдсангүй.</p>
        </div>
      ) : eliminated ? (
        <div>
          <h2 className="text-xl font-bold text-[var(--danger)]">
            🔴 {eliminated.displayName.toUpperCase()} ТОГЛООМООС ХАСАГДЛАА
          </h2>
          {eliminated.revealedRole && (
            <p className="text-muted mt-1">
              Түүний дүр: {ROLE_EMOJI[eliminated.revealedRole]} {ROLE_LABELS[eliminated.revealedRole]}
            </p>
          )}
        </div>
      ) : null}
    </main>
  );
}

function GameOverScreen({
  publicView,
  you,
  busy,
  onPlayAgain,
  onLeave,
}: {
  publicView: NonNullable<ReturnType<typeof useRoom>["publicView"]>;
  you: string;
  busy: boolean;
  onPlayAgain: () => void;
  onLeave: () => void;
}) {
  return (
    <main className="flex-1 flex flex-col px-5 py-8 gap-6 fade-in-up">
      <div className="text-center flex flex-col items-center gap-2">
        <div className="text-6xl">🏆</div>
        <h1 className="text-2xl font-bold">ТОГЛООМ ДУУСЛАА</h1>
        {publicView.winner && (
          <p className="text-3xl font-black text-glow mt-1">{WINNER_LABELS[publicView.winner]} ЯЛЛАА!</p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <PlayerList players={publicView.players} showRoles youId={you} />
      </div>

      <div className="flex flex-col gap-3">
        <button onClick={onPlayAgain} disabled={busy} className="btn-primary text-lg">
          ДАХИН ТОГЛОХ
        </button>
        <button onClick={onLeave} className="btn-secondary text-lg">
          ӨРӨӨНӨӨС ГАРАХ
        </button>
      </div>
    </main>
  );
}

