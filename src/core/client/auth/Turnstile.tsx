import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { getJson } from "./api";
import { strings } from "./strings";
import { Muted } from "./ui";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    o: { sitekey: string; callback: (t: string) => void; "expired-callback"?: () => void; "error-callback"?: () => void },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js";
let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `${SCRIPT}?render=explicit`;
    s.async = true;
    s.onload = () => {
      resolve();
    };
    s.onerror = () => {
      loading = null;
      reject(new Error("turnstile_load_failed"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * onToken(token) when solved, onToken(null) when expired/failed. Tokens are single-use:
 * bump resetKey after every submit to get a fresh one. An empty site key means "no Turnstile" (token "").
 */
export function Turnstile({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey: number }) {
  const config = useQuery({
    queryKey: ["auth", "config"],
    queryFn: () => getJson<{ turnstileSiteKey: string }>("/api/auth/config"),
    staleTime: Infinity,
  });
  const siteKey = config.data?.turnstileSiteKey;
  const host = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const lastReset = useRef(resetKey);

  useEffect(() => {
    if (siteKey === undefined) return;
    if (siteKey === "") {
      onToken("");
      return;
    }
    let cancelled = false;
    loadScript().then(
      () => {
        const el = host.current;
        if (cancelled || !el || !window.turnstile) return;
        widget.current = window.turnstile.render(el, {
          sitekey: siteKey,
          callback: (t) => {
            onToken(t);
          },
          "expired-callback": () => {
            onToken(null);
          },
          "error-callback": () => {
            onToken(null);
          },
        });
      },
      () => {
        onToken(null);
      },
    );
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, onToken]);

  useEffect(() => {
    if (lastReset.current === resetKey) return;
    lastReset.current = resetKey;
    if (widget.current) window.turnstile?.reset(widget.current);
  }, [resetKey]);

  return (
    <div>
      <div ref={host} />
      {siteKey === undefined && <Muted>{strings.turnstileLoading}</Muted>}
    </div>
  );
}
