import { useNavigate } from "@tanstack/react-router";
import { usePasskeyRegistration } from "./passkey-hooks";
import { strings } from "./strings";
import { AuthLayout, ErrorText, Muted, primaryButton, secondaryButton } from "./ui";

/** iOS Safari in a normal tab (not the installed home-screen app): passkey login is only reliable in the PWA (A-13). */
export function isIosBrowserTab(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!ios) return false;
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  return !standalone;
}

export function PasskeySetupPage() {
  const s = strings.passkeySetup;
  const navigate = useNavigate();
  const done = () => {
    void navigate({ to: "/", replace: true });
  };
  const reg = usePasskeyRegistration(true, done);

  return (
    <AuthLayout title={s.title}>
      <Muted>{s.intro}</Muted>
      {isIosBrowserTab() && <Muted>{s.iosHint}</Muted>}
      {reg.needsElevation ? (
        <Muted>{s.needsElevation}</Muted>
      ) : (
        <button type="button" className={primaryButton} disabled={!reg.ready} onClick={() => void reg.register()}>
          {reg.ready ? s.add : s.preparing}
        </button>
      )}
      {reg.message && <ErrorText>{reg.message}</ErrorText>}
      <button type="button" className={secondaryButton} onClick={done}>
        {s.later}
      </button>
    </AuthLayout>
  );
}
