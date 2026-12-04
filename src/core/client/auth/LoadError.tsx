import { strings } from "./strings";
import { AuthLayout, Muted, primaryButton } from "./ui";

/** Root error screen: German text only, never the raw error. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <AuthLayout title={strings.loadError.title}>
      <Muted>{strings.loadError.text}</Muted>
      <button type="button" className={primaryButton} onClick={onRetry}>
        {strings.loadError.retry}
      </button>
    </AuthLayout>
  );
}
