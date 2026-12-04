import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useState, type SubmitEvent as FormSubmit } from "react";
import { ApiError } from "../api";
import { ME_KEY, errorText, isCancelled, postJson, setFlow, type OptionsResponse } from "./api";
import { safeNext } from "./safe-next";
import { strings } from "./strings";
import { Turnstile } from "./Turnstile";
import { AuthLayout, ErrorText, Field, Muted, linkButton, primaryButton, secondaryButton } from "./ui";

const OPTIONS_KEY = ["auth", "passkey-login-options"];

export function LoginPage() {
  const search: Record<string, unknown> = useSearch({ strict: false });
  const next = typeof search["next"] === "string" ? search["next"] : undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const s = strings.login;

  // Options are fetched BEFORE the tap: iOS only honours the WebAuthn call inside the click's user activation.
  const options = useQuery({
    queryKey: OPTIONS_KEY,
    queryFn: () => postJson<OptionsResponse<PublicKeyCredentialRequestOptionsJSON>>("/api/auth/passkey/login/options"),
    // The server challenge lives 5 min: refresh before that, and when a resumed PWA comes back
    // to the foreground with stale options (timers do not run while the app is suspended).
    staleTime: 4 * 60_000,
    refetchInterval: 4 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const [passwordMode, setPasswordMode] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  const onPasskey = async () => {
    const data = options.data;
    if (!data) return;
    setHint(null);
    setPasskeyError(null);
    try {
      const response = await startAuthentication({ optionsJSON: data.options });
      await postJson("/api/auth/passkey/login/verify", { challengeId: data.challengeId, response });
      await qc.invalidateQueries({ queryKey: ME_KEY });
      await navigate({ to: safeNext(next ?? null), replace: true });
    } catch (e) {
      if (isCancelled(e)) setHint(s.passkeyCancelled);
      else if (e instanceof ApiError && e.status === 401) setHint(s.passkeyUnknown);
      else setPasskeyError(errorText(e));
      // Challenges are single-use: get a fresh one for the next tap.
      void options.refetch();
    }
  };

  // Turnstile (password path only)
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const onToken = useCallback((t: string | null) => {
    setToken(t);
  }, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lockHint, setLockHint] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (ev: FormSubmit) => {
    ev.preventDefault();
    if (token === null) return;
    setBusy(true);
    setError(null);
    setLockHint(false);
    try {
      const { flowId } = await postJson<{ flowId: string }>("/api/auth/login/password", {
        email,
        password,
        turnstileToken: token,
      });
      setFlow({ flowId, purpose: "login" });
      await navigate({ to: "/verify", search: next ? { next } : {}, replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setError(s.invalidCredentials);
        setLockHint(true);
      } else setError(errorText(e));
    } finally {
      setBusy(false);
      setToken(null);
      setResetKey((k) => k + 1);
    }
  };

  return (
    <AuthLayout title={s.title}>
      <button type="button" className={primaryButton} disabled={!options.data} onClick={() => void onPasskey()}>
        {options.data || options.isError ? s.passkey : s.passkeyLoading}
      </button>
      {hint && <Muted>{hint}</Muted>}
      {passkeyError && <ErrorText>{passkeyError}</ErrorText>}
      {!passwordMode && (
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            setPasswordMode(true);
          }}
        >
          {s.usePassword}
        </button>
      )}
      {passwordMode && (
        <form className="space-y-3" onSubmit={(e) => void onSubmit(e)}>
          <Field
            label={strings.fields.email}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
          />
          <Field
            label={strings.fields.password}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
          />
          <Turnstile onToken={onToken} resetKey={resetKey} />
          {error && <ErrorText>{error}</ErrorText>}
          {lockHint && <Muted>{s.lockHint}</Muted>}
          <button type="submit" className={primaryButton} disabled={busy || token === null}>
            {s.submit}
          </button>
        </form>
      )}
      <p className="flex justify-between text-sm">
        <Link to="/register" className={linkButton}>
          {s.register}
        </Link>
        <Link to="/forgot" className={linkButton}>
          {s.forgot}
        </Link>
      </p>
    </AuthLayout>
  );
}
