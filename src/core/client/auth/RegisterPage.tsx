import { Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useState, type SubmitEvent as FormSubmit } from "react";
import { errorText, postJson, setFlow } from "./api";
import { strings } from "./strings";
import { Turnstile } from "./Turnstile";
import { AuthLayout, ErrorText, Field, Muted, linkButton, primaryButton } from "./ui";

export function RegisterPage() {
  const s = strings.register;
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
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
      const { flowId } = await postJson<{ flowId: string }>("/api/auth/register/start", {
        email,
        password,
        turnstileToken: token,
      });
      setFlow({ flowId, purpose: "register" });
      await navigate({ to: "/verify", search: {}, replace: true });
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
        <Field
          label={strings.fields.password}
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
          }}
        />
        <Turnstile onToken={onToken} resetKey={resetKey} />
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" className={primaryButton} disabled={busy || token === null}>
          {s.submit}
        </button>
      </form>
      <Link to="/login" className={linkButton}>
        {s.haveAccount}
      </Link>
    </AuthLayout>
  );
}
