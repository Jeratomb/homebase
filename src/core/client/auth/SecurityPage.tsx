import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type SubmitEvent as FormSubmit } from "react";
import { ApiError, apiFetch } from "../api";
import {
  ME_KEY,
  errorText,
  getJson,
  isCancelled,
  meQueryOptions,
  postJson,
  type OptionsResponse,
  type PasskeyItem,
  type SessionItem,
} from "./api";
import { logout } from "./logout";
import { usePasskeyRegistration } from "./passkey-hooks";
import { strings } from "./strings";
import { AuthLayout, ErrorText, Field, Muted, primaryButton, secondaryButton } from "./ui";

const e = strings.security.elevation;
const fmtMs = (ms: number) => new Date(ms).toLocaleDateString("de-DE");
const fmtDay = (day: number) => new Date(day * 86_400_000).toLocaleDateString("de-DE");

/** Passkey first (options fetched before the tap), mail code as fallback. */
function ElevationPanel({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const options = useQuery({
    queryKey: ["auth", "elevate-options"],
    queryFn: () => postJson<OptionsResponse<PublicKeyCredentialRequestOptionsJSON>>("/api/auth/elevate/passkey/options"),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [flowId, setFlowId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    await qc.invalidateQueries({ queryKey: ME_KEY });
    // A registration-options query that failed with elevation_required must be retried now.
    await qc.invalidateQueries({ queryKey: ["auth", "passkey-register-options"] });
    onDone();
  };

  const onPasskey = async () => {
    const data = options.data;
    if (!data) return;
    setError(null);
    try {
      const response = await startAuthentication({ optionsJSON: data.options });
      await postJson("/api/auth/elevate/passkey/verify", { challengeId: data.challengeId, response });
      await finish();
    } catch (err) {
      setError(isCancelled(err) ? e.failed : errorText(err, e.failed));
      void options.refetch();
    }
  };

  const onMail = async () => {
    setError(null);
    try {
      const res = await postJson<{ flowId: string }>("/api/auth/elevate/start");
      setFlowId(res.flowId);
    } catch (err) {
      setError(errorText(err, e.failed));
    }
  };

  const onCode = async (ev: FormSubmit) => {
    ev.preventDefault();
    if (!flowId) return;
    setError(null);
    try {
      await postJson("/api/auth/elevate/verify", { flowId, code });
      await finish();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 ? e.codeInvalid : errorText(err, e.failed));
      setCode("");
    }
  };

  return (
    <section className="space-y-3 rounded-md border border-border p-4">
      <h2 className="font-medium text-text">{e.title}</h2>
      <Muted>{e.text}</Muted>
      {options.data && (
        <button type="button" className={primaryButton} onClick={() => void onPasskey()}>
          {e.passkey}
        </button>
      )}
      {flowId === null ? (
        <button type="button" className={secondaryButton} onClick={() => void onMail()}>
          {e.mail}
        </button>
      ) : (
        <form className="space-y-3" onSubmit={(ev) => void onCode(ev)}>
          <Field
            label={e.codeLabel}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(ev) => {
              setCode(ev.target.value.replace(/\D/g, "").slice(0, 6));
            }}
          />
          <button type="submit" className={primaryButton} disabled={code.length !== 6}>
            {e.submit}
          </button>
        </form>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <button type="button" className={secondaryButton} onClick={onCancel}>
        {e.cancel}
      </button>
    </section>
  );
}

type Pending = { kind: "delete"; id: string } | { kind: "add" };

export function SecurityPage() {
  const s = strings.security;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const me = useQuery(meQueryOptions());
  const sessions = useQuery({ queryKey: ["auth", "sessions"], queryFn: () => getJson<{ sessions: SessionItem[] }>("/api/auth/sessions") });
  const passkeys = useQuery({ queryKey: ["auth", "passkeys"], queryFn: () => getJson<{ passkeys: PasskeyItem[] }>("/api/auth/passkeys") });
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Compared with the fetch time, not the live clock: the server enforces the window anyway (403 elevation_required).
  const elevatedByMe = me.data?.elevatedUntil != null && me.data.elevatedUntil > me.dataUpdatedAt;
  const reg = usePasskeyRegistration(elevatedByMe);
  const elevated = elevatedByMe && !reg.needsElevation;

  const revoke = useMutation({
    mutationFn: async (item: SessionItem) => {
      await apiFetch(`/api/auth/sessions/${item.id}`, { method: "DELETE" });
      return item;
    },
    onSuccess: async (item) => {
      // Revoking the current session cleared the cookie: back to the login page.
      if (item.current) await logout(qc, navigate, false);
      else await qc.invalidateQueries({ queryKey: ["auth", "sessions"] });
    },
    onError: (err) => {
      setError(errorText(err));
    },
  });

  const deletePasskey = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/api/auth/passkeys/${id}`, { method: "DELETE" });
      await qc.invalidateQueries({ queryKey: ["auth", "passkeys"] });
    } catch (err) {
      if (err instanceof ApiError && err.code === "elevation_required") setPending({ kind: "delete", id });
      else setError(errorText(err));
    }
  };

  const onDelete = (id: string) => {
    if (!elevated) setPending({ kind: "delete", id });
    else void deletePasskey(id);
  };

  const onElevated = () => {
    const p = pending;
    setPending(null);
    if (p?.kind === "delete") void deletePasskey(p.id);
    // kind "add": the registration options load now; the user taps "add" once they are ready.
  };

  return (
    <AuthLayout title={s.title}>
      {error && <ErrorText>{error}</ErrorText>}
      {pending && <ElevationPanel onDone={onElevated} onCancel={() => { setPending(null); }} />}

      <section className="space-y-2">
        <h2 className="font-medium text-text">{s.sessions}</h2>
        {sessions.isError && <ErrorText>{s.loadFailed}</ErrorText>}
        <ul className="space-y-2">
          {sessions.data?.sessions.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
              <span>
                <span className="block text-text">
                  {it.deviceLabel}
                  {it.current && <strong> · {s.current}</strong>}
                </span>
                <span className="text-text-muted">
                  {s.created} {fmtMs(it.createdAt)} · {s.lastSeen} {fmtDay(it.lastSeenDay)}
                </span>
              </span>
              <button type="button" className="text-danger underline" onClick={() => { revoke.mutate(it); }}>
                {it.current ? strings.logout : s.revoke}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-medium text-text">{s.passkeys}</h2>
        {passkeys.isError && <ErrorText>{s.loadFailed}</ErrorText>}
        {passkeys.data?.passkeys.length === 0 && <Muted>{s.noPasskeys}</Muted>}
        <ul className="space-y-2">
          {passkeys.data?.passkeys.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
              <span>
                <span className="block text-text">{it.deviceLabel}</span>
                <span className="text-text-muted">
                  {s.created} {fmtMs(it.createdAt)} · {s.lastUsed} {it.lastUsedAt === null ? s.never : fmtMs(it.lastUsedAt)}
                </span>
              </span>
              <button type="button" className="text-danger underline" onClick={() => { onDelete(it.id); }}>
                {s.delete}
              </button>
            </li>
          ))}
        </ul>
        {elevated ? (
          <button type="button" className={primaryButton} disabled={!reg.ready} onClick={() => void reg.register()}>
            {reg.ready ? s.addReady : strings.passkeySetup.preparing}
          </button>
        ) : (
          <button type="button" className={secondaryButton} onClick={() => { setPending({ kind: "add" }); }}>
            {s.addPasskey}
          </button>
        )}
        {reg.message && <ErrorText>{reg.message}</ErrorText>}
      </section>

      <button type="button" className={secondaryButton} onClick={() => void logout(qc, navigate)}>
        {strings.logout}
      </button>
    </AuthLayout>
  );
}
