/** Only own, relative paths survive (security design S-07); everything else becomes "/". */
export function safeNext(raw: string | null | undefined): string {
  if (typeof raw !== "string" || raw === "") return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  // Backslashes and control characters are treated as separators or stripped by browsers.
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return "/";
  return raw;
}
