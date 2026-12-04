import { router } from "expo-router";

export type ShareParams = {
  text: string;
  riferimento: string;
  link: string;
  kicker?: string;
  colore?: string;
  target?: string;
};

export function openShare(p: ShareParams): void {
  const params: Record<string, string> = {};
  (Object.keys(p) as (keyof ShareParams)[]).forEach((k) => {
    const v = p[k];
    if (v !== undefined) params[k] = v;
  });
  router.push({ pathname: "/share", params });
}
