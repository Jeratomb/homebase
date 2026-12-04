import { startRegistration, type PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/browser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "../api";
import { ME_KEY, errorText, isCancelled, postJson, type OptionsResponse } from "./api";
import { strings } from "./strings";

const KEY = ["auth", "passkey-register-options"];

/**
 * Registration options are fetched BEFORE the tap (iOS user activation); `register` must be
 * called directly from the click handler. Needs a recently confirmed session (`enabled`).
 */
export function usePasskeyRegistration(enabled: boolean, onRegistered?: () => void) {
  const qc = useQueryClient();
  const options = useQuery({
    queryKey: KEY,
    queryFn: () => postJson<OptionsResponse<PublicKeyCredentialCreationOptionsJSON>>("/api/auth/passkey/register/options"),
    enabled,
    staleTime: 4 * 60_000,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [message, setMessage] = useState<string | null>(null);

  const needsElevation = options.error instanceof ApiError && options.error.code === "elevation_required";

  const register = async () => {
    const data = options.data;
    if (!data) return;
    setMessage(null);
    try {
      const response = await startRegistration({ optionsJSON: data.options });
      await postJson("/api/auth/passkey/register/verify", { challengeId: data.challengeId, response });
      await qc.invalidateQueries({ queryKey: ["auth", "passkeys"] });
      await qc.invalidateQueries({ queryKey: ME_KEY });
      onRegistered?.();
    } catch (e) {
      setMessage(isCancelled(e) ? strings.passkeySetup.cancelled : errorText(e, strings.passkeySetup.failed));
      void options.refetch();
    }
  };

  return { ready: options.data !== undefined, needsElevation, message, register };
}
