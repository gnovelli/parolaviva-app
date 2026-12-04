import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { storage } from "@/src/utils/storage";

const STORAGE_KEY = "pv_local_v1";

export type Intention = "liturgia" | "tema" | "piano";

export type PlanProgress = { startedAt: string; done: number[]; completedAt?: string };

export type BadgeId = "primo-passo" | "piano-completo" | "lectio" | "ambasciatore" | "notte-stelle";

export const BADGES: Record<BadgeId, { title: string; desc: string; icon: string }> = {
  "primo-passo": { title: "Primo passo", desc: "Hai letto il primo giorno di un piano", icon: "feather" },
  "piano-completo": { title: "Cammino compiuto", desc: "Hai completato un piano di lettura", icon: "award" },
  lectio: { title: "In ascolto", desc: "Hai vissuto la tua prima Lectio Divina", icon: "book-open" },
  ambasciatore: { title: "Seminatore", desc: "Hai condiviso la Parola per la prima volta", icon: "send" },
  "notte-stelle": { title: "Notte di Stelle", desc: "5 condivisioni: sblocca il tema card notturno", icon: "moon" },
};

export type LocalState = {
  loaded: boolean;
  onboarded: boolean;
  intention: Intention | null;
  plans: Record<string, PlanProgress>;
  shares: number;
  badges: BadgeId[];
};

export type LocalActions = {
  completeOnboarding: (intention: Intention) => void;
  toggleDay: (planId: string, day: number, totalDays: number) => { newlyCompleted: boolean };
  resetPlan: (planId: string) => void;
  completeLectio: () => void;
  registerShare: () => void;
};

type LocalContextValue = LocalState & LocalActions;

const initial: LocalState = {
  loaded: false,
  onboarded: false,
  intention: null,
  plans: {},
  shares: 0,
  badges: [],
};

const LocalContext = createContext<LocalContextValue | null>(null);

function withBadge(state: LocalState, badge: BadgeId): LocalState {
  return state.badges.includes(badge) ? state : { ...state, badges: [...state.badges, badge] };
}

export function LocalProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LocalState>(initial);
  // Specchio sincrono dello stato: le azioni calcolano il nuovo stato dallo snapshot corrente.
  const ref = useRef<LocalState>(initial);

  const commit = useCallback((next: LocalState) => {
    ref.current = next;
    setState(next);
    const { loaded: _loaded, ...persist } = next;
    void storage.setItem(STORAGE_KEY, JSON.stringify(persist));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const raw = await storage.getItem<string | null>(STORAGE_KEY, null);
      let parsed: Partial<LocalState> = {};
      try {
        parsed = raw ? (JSON.parse(raw) as Partial<LocalState>) : {};
      } catch {
        parsed = {};
      }
      if (!alive) return;
      // Fino alla 0.2.x la Lectio salvava riflessioni scritte: ora non si salvano più e quelle esistenti si rimuovono.
      const hadReflections = "reflections" in parsed;
      delete (parsed as Record<string, unknown>).reflections;
      const next: LocalState = { ...initial, ...parsed, loaded: true };
      if (hadReflections) {
        commit(next);
      } else {
        ref.current = next;
        setState(next);
      }
    })();
    return () => {
      alive = false;
    };
  }, [commit]);

  const completeOnboarding = useCallback(
    (intention: Intention) => commit({ ...ref.current, onboarded: true, intention }),
    [commit],
  );

  const toggleDay = useCallback(
    (planId: string, day: number, totalDays: number) => {
      const cur = ref.current;
      const plan: PlanProgress = cur.plans[planId] ?? { startedAt: new Date().toISOString(), done: [] };
      const isDone = plan.done.includes(day);
      const done = isDone ? plan.done.filter((d) => d !== day) : [...plan.done, day].sort((a, b) => a - b);
      const allDone = done.length >= totalDays;
      const wasCompleted = Boolean(plan.completedAt);
      const newlyCompleted = allDone && !wasCompleted;
      const updated: PlanProgress = { ...plan, done };
      if (allDone) updated.completedAt = plan.completedAt ?? new Date().toISOString();
      else delete updated.completedAt;

      let next: LocalState = { ...cur, plans: { ...cur.plans, [planId]: updated } };
      if (!isDone && done.length > 0) next = withBadge(next, "primo-passo");
      if (newlyCompleted) next = withBadge(next, "piano-completo");
      commit(next);
      return { newlyCompleted };
    },
    [commit],
  );

  const resetPlan = useCallback(
    (planId: string) => {
      const plans = { ...ref.current.plans };
      delete plans[planId];
      commit({ ...ref.current, plans });
    },
    [commit],
  );

  const completeLectio = useCallback(() => commit(withBadge(ref.current, "lectio")), [commit]);

  const registerShare = useCallback(() => {
    const cur = ref.current;
    const shares = cur.shares + 1;
    let next: LocalState = { ...cur, shares };
    next = withBadge(next, "ambasciatore");
    if (shares >= 5) next = withBadge(next, "notte-stelle");
    commit(next);
  }, [commit]);

  const value = useMemo<LocalContextValue>(
    () => ({
      ...state,
      completeOnboarding,
      toggleDay,
      resetPlan,
      completeLectio,
      registerShare,
    }),
    [state, completeOnboarding, toggleDay, resetPlan, completeLectio, registerShare],
  );

  return <LocalContext.Provider value={value}>{children}</LocalContext.Provider>;
}

export function useLocal(): LocalContextValue {
  const ctx = useContext(LocalContext);
  if (!ctx) throw new Error("useLocal deve essere usato dentro LocalProvider");
  return ctx;
}
