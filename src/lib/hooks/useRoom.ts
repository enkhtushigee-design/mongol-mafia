"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost, ApiError } from "../api/client";
import { getBrowserSupabase } from "../supabase/client";
import type { PrivateRoomView, PublicRoomView } from "../game/authorize";
import type { JokerGroup, NightGroupPhase } from "../game/types";
import { rememberPlayer } from "../roomStorage";

interface StatePayload {
  you: string;
  public: PublicRoomView;
  private: PrivateRoomView | null;
}

const TICK_INTERVAL_MS = 2500;

export function useRoom(code: string) {
  const [you, setYou] = useState<string | null>(null);
  const [publicView, setPublicView] = useState<PublicRoomView | null>(null);
  const [privateView, setPrivateView] = useState<PrivateRoomView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Ticks once a second so `secondsLeft` below can be derived at render time
  // instead of pushed via setState-in-effect (see the countdown effect).
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Loading is derived, not stored: we haven't loaded anything until either
  // a state payload or an error has arrived.
  const loading = !publicView && !error;

  const youRef = useRef<string | null>(null);

  const applyPayload = useCallback(
    (payload: StatePayload) => {
      setYou(payload.you);
      youRef.current = payload.you;
      setPublicView(payload.public);
      setPrivateView(payload.private);
      if (payload.public.players.find((p) => p.id === payload.you)) {
        rememberPlayer(code, payload.you, payload.public.players.find((p) => p.id === payload.you)!.displayName);
      }
    },
    [code]
  );

  // Initial load
  useEffect(() => {
    let cancelled = false;
    apiGet<StatePayload>(`/api/rooms/${code}/state`)
      .then((payload) => {
        if (!cancelled) applyPayload(payload);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Холболтын алдаа гарлаа.");
      });
    return () => {
      cancelled = true;
    };
  }, [code, applyPayload]);

  // Realtime subscriptions: public room channel always; private player
  // channel once we know our own player id.
  useEffect(() => {
    const supabase = getBrowserSupabase();
    const roomChannel = supabase
      .channel(`room:${code}`, { config: { private: true } })
      .on("broadcast", { event: "state" }, ({ payload }) => {
        setPublicView(payload as PublicRoomView);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(roomChannel);
    };
  }, [code]);

  useEffect(() => {
    if (!you) return;
    const supabase = getBrowserSupabase();
    const playerChannel = supabase
      .channel(`player:${you}`, { config: { private: true } })
      .on("broadcast", { event: "state" }, ({ payload }) => {
        setPrivateView(payload as PrivateRoomView);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(playerChannel);
    };
  }, [you]);

  // Server-authoritative clock: poll tick() regularly (also doubles as our
  // connectivity heartbeat), pausing while the tab is hidden.
  useEffect(() => {
    let stopped = false;
    async function doTick() {
      if (document.hidden || stopped) return;
      try {
        const payload = await apiPost<StatePayload>(`/api/rooms/${code}/tick`);
        if (!stopped) applyPayload(payload);
      } catch {
        // Transient network errors are fine to ignore — we'll retry on the next tick.
      }
    }
    const interval = setInterval(doTick, TICK_INTERVAL_MS);
    const onVisible = () => {
      if (!document.hidden) doTick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [code, applyPayload]);

  // An always-running 1s clock. `secondsLeft` below is derived from it at
  // render time (never authoritative — just for showing "MM:SS" locally
  // without hitting the server every second; the real clock lives on the
  // server via phase_ends_at, enforced by the tick endpoint).
  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const secondsLeft = publicView?.phaseEndsAt
    ? Math.max(0, Math.round((new Date(publicView.phaseEndsAt).getTime() - nowTick) / 1000))
    : null;

  const runAction = useCallback(
    async (fn: () => Promise<StatePayload>) => {
      setBusy(true);
      setError(null);
      try {
        const payload = await fn();
        applyPayload(payload);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Алдаа гарлаа. Дахин оролдоно уу.");
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [applyPayload]
  );

  const setReady = useCallback(
    (ready: boolean) => runAction(() => apiPost(`/api/rooms/${code}/ready`, { ready })),
    [code, runAction]
  );

  const selectNightTarget = useCallback(
    (group: NightGroupPhase, targetPlayerId: string) =>
      runAction(() => apiPost(`/api/rooms/${code}/night-action`, { group, action: "select", targetPlayerId })),
    [code, runAction]
  );

  const confirmNightAction = useCallback(
    (group: NightGroupPhase) =>
      runAction(() => apiPost(`/api/rooms/${code}/night-action`, { group, action: "confirm" })),
    [code, runAction]
  );

  const chooseJokerGroup = useCallback(
    (jokerGroup: JokerGroup) => runAction(() => apiPost(`/api/rooms/${code}/joker-setup`, { jokerGroup })),
    [code, runAction]
  );

  const castVote = useCallback(
    (targetPlayerId: string) => runAction(() => apiPost(`/api/rooms/${code}/vote`, { targetPlayerId })),
    [code, runAction]
  );

  const playAgain = useCallback(
    () => runAction(() => apiPost(`/api/rooms/${code}/play-again`)),
    [code, runAction]
  );

  // Not routed through runAction/applyPayload: the response here has no
  // `you`/`private` (there's no "own view" for a player who just removed
  // themselves) — the caller navigates away on success instead of rendering
  // anything further.
  const leaveRoom = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await apiPost<{ left: boolean }>(`/api/rooms/${code}/leave`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Алдаа гарлаа. Дахин оролдоно уу.");
      throw err;
    } finally {
      setBusy(false);
    }
  }, [code]);

  return {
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
  };
}
