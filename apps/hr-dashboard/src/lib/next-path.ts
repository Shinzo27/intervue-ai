/** Read a safe same-origin `?next=` path, falling back to the dashboard. */
export function nextPath(fallback = "/dashboard"): string {
  if (typeof window === "undefined") return fallback;
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

/** Carries the current `?next=` onto another auth page link (sign-in ↔ sign-up). */
export function withNext(path: string, search: string): string {
  const next = new URLSearchParams(search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? `${path}?next=${encodeURIComponent(next)}` : path;
}
