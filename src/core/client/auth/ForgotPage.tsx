import { Link } from "@tanstack/react-router";
import { useCallback, useState, type SubmitEvent as FormSubmit } from "react";
import { errorText, postJson } from "./api";
import { strings } from "./strings";
import { Turnstile } from "./Turnstile";
import { AuthLayout, ErrorText, Field, Muted, linkButton, primaryButton } from "./ui";

export function ForgotPage() {
  const s = strings.forgot;
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onToken = useCallback((t: string | null) => {
    setToken(t);
  }, []);

  const onSubmit = async (ev: FormSubmit) => {
    ev.preventDefault();
    if (token === null) return;
    setBusy(true);
    setError(null);
    try {
      await postJson("/api/auth/password/forgot", { email, turnstileToken: token });
      setDone(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      setToken(null);
      setResetKey((k) => k + 1);
    }
  };

  return (
    <AuthLayout title={s.title}>
      {done ? (
        <Muted>{s.done}</Muted>
      ) : (
        <>
          <Muted>{s.intro}</Muted>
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
            <Turnstile onToken={onToken} resetKey={resetKey} />
            {error && <ErrorText>{error}</ErrorText>}
            <button type="submit" className={primaryButton} disabled={busy || token === null}>
              {s.submit}
            </button>
          </form>
        </>
      )}
      <Link to="/login" className={linkButton}>
        {s.back}
      </Link>
    </AuthLayout>
  );
}
