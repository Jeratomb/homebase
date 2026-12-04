import { useRouter } from "@tanstack/react-router";
import { strings } from "./strings";
import { AuthLayout, Muted, primaryButton } from "./ui";

/** Root error screen: German text only, never the raw error. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const router = useRouter();
  // The error came from beforeLoad: resetting the boundary alone re-throws the stored match error,
  // so the loaders (and the session gate) must run again.
  const retry = () => {
    onRetry();
    void router.invalidate();
  };
  return (
    <AuthLayout title={strings.loadError.title}>
      <Muted>{strings.loadError.text}</Muted>
      <button type="button" className={primaryButton} onClick={retry}>
        {strings.loadError.retry}
      </button>
    </AuthLayout>
  );
}
