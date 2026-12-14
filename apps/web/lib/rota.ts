"use client";

import { useSyncExternalStore } from "react";

export type Rota = { v: string; p: Record<string, string> };

const ler = () => (typeof location === "undefined" ? "" : location.hash);
function assinar(f: () => void) {
  addEventListener("hashchange", f);
  return () => removeEventListener("hashchange", f);
}
export function useRota(): Rota {
  const hash = useSyncExternalStore(assinar, ler, () => "");
  const [v = "", q = ""] = hash.replace(/^#\/?/, "").split("?");
  return { v, p: Object.fromEntries(new URLSearchParams(q)) };
}
export function ir(v: string, p: Record<string, string> = {}) {
  const q = new URLSearchParams(p).toString();
  location.hash = `/${v}${q ? `?${q}` : ""}`;
  scrollTo(0, 0);
}
