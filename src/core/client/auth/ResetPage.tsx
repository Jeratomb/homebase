import { Link } from "@tanstack/react-router";
import { useEffect, useState, type SubmitEvent as FormSubmit } from "react";
import { ApiError } from "../api";
import { errorText, postJson } from "./api";
import { strings } from "./strings";
import { AuthLayout, ErrorText, Field, Muted, linkButton, primaryButton } from "./ui";

function readToken(): string | null {
  return new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
}

export function ResetPage() {
  const s = strings.reset;
  // Read only; nothing is sent on load (mail scanners/prefetch must not consume the token, A-12).
  const [token] = useState(readToken);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(token === null || token === "" ? s.invalid : null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  // Keep the token out of the address bar and history entry.
  useEffect(() => {
    if (window.location.hash !== "") {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  }, []);

  const onSubmit = async (ev: FormSubmit) => {
    ev.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await postJson("/api/auth/password/reset", { token, password });
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError && e.code === "invalid_token" ? s.invalid : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={s.title}>
      {done ? (
        <>
          <Muted>{s.done}</Muted>
          <Muted>{s.checkDevices}</Muted>
          <Link to="/login" className={linkButton}>
            {s.toLogin}
          </Link>
        </>
      ) : (
        <>
          <form className="space-y-3" onSubmit={(e) => void onSubmit(e)}>
            <Field
              label={strings.fields.newPassword}
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
            {error && <ErrorText>{error}</ErrorText>}
            <button type="submit" className={primaryButton} disabled={busy || !token}>
              {s.submit}
            </button>
          </form>
          <Link to="/forgot" className={linkButton}>
            {s.newLink}
          </Link>
        </>
      )}
    </AuthLayout>
  );
}
