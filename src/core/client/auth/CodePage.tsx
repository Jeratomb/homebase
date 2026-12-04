import { useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import { useState, type SubmitEvent as FormSubmit } from "react";
import { ApiError } from "../api";
import { ME_KEY, errorText, getFlow, postJson, setFlow } from "./api";
import { safeNext } from "./safe-next";
import { strings } from "./strings";
import { AuthLayout, ErrorText, Field, Muted, linkButton, primaryButton } from "./ui";

export function CodePage() {
  const s = strings.code;
  const search: Record<string, unknown> = useSearch({ strict: false });
  const next = typeof search["next"] === "string" ? search["next"] : undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [flow] = useState(getFlow);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  // Reload or direct visit: the flowId only lives in memory, so there is nothing to continue.
  if (!flow) return <Navigate to="/login" replace />;

  const onSubmit = async (ev: FormSubmit) => {
    ev.preventDefault();
    if (code.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const path = flow.purpose === "register" ? "/api/auth/register/verify" : "/api/auth/login/verify";
      await postJson(path, { flowId: flow.flowId, code });
      setFlow(null);
      await qc.invalidateQueries({ queryKey: ME_KEY });
      if (flow.purpose === "register") await navigate({ to: "/passkey-setup", replace: true });
      else await navigate({ to: safeNext(next ?? null), replace: true });
    } catch (e) {
      // Login tells a wrong code (retry here) from a dead flow (restart). Registration keeps every
      // failure collapsed into invalid_code (ruling R8, whitelist oracle), so it always restarts.
      if (e instanceof ApiError && e.status === 400 && flow.purpose === "login" && e.code === "invalid_code") {
        setError(s.wrongCode);
      } else if (e instanceof ApiError && e.status === 400) {
        setError(s.invalid);
        setFailed(true);
      } else setError(errorText(e));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={s.title}>
      <Muted>{s.intro}</Muted>
      <form className="space-y-3" onSubmit={(e) => void onSubmit(e)}>
        <Field
          label={s.label}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
          }}
        />
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" className={primaryButton} disabled={busy || code.length !== 6}>
          {s.submit}
        </button>
      </form>
      <Muted>{s.noMail}</Muted>
      {failed && (
        <Link to={flow.purpose === "register" ? "/register" : "/login"} className={linkButton}>
          {s.restart}
        </Link>
      )}
    </AuthLayout>
  );
}
