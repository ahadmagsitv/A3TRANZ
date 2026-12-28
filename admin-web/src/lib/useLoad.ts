"use client";
import { useCallback, useEffect, useState } from "react";
import { message } from "@/data/repos/format";

/** Loads `fetcher` on mount and whenever `key` changes. `data` is undefined until the first answer. */
export function useLoad<T>(fetcher: () => Promise<T>, key: string = "") {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    fetcher().then(
      (data) => alive && setState({ key, data }),
      (e: unknown) => alive && setState((s) => ({ ...(s.key === key ? s : {}), key, error: message(e) })),
    );
    return () => {
      alive = false;
    };
    // The caller's `key` names everything the fetcher depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  const current = state.key === key ? state : { key };
  return {
    data: current.data,
    error: current.error,
    reload: useCallback(() => setTick((t) => t + 1), []),
    setData: useCallback((data: T) => setState((s) => ({ key: s.key, data })), []),
  };
}
