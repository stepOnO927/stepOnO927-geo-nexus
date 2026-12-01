import { useSyncExternalStore } from "react";

// Hash router so deep links work on static hosting (GitHub Pages).
const subs = new Set<() => void>();
const get = () => location.hash.replace(/^#/, "") || "/";
addEventListener("hashchange", () => subs.forEach(f => f()));
export const useRoute = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, get);
export function navigate(path: string) { if (get() === path) subs.forEach(f => f()); else location.hash = path; window.scrollTo(0, 0); }
export function parseRoute(r: string) {
  const [path, q = ""] = r.split("?");
  return { parts: path.split("/").filter(Boolean), q: Object.fromEntries(new URLSearchParams(q)) };
}
