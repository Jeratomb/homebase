import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { logout } from "./logout";
import { strings } from "./strings";
import { AuthLayout, Muted, linkButton, secondaryButton } from "./ui";

export function NoHouseholdPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return (
    <AuthLayout title={strings.noHousehold.title}>
      <Muted>{strings.noHousehold.text}</Muted>
      <Link to="/settings/security" className={linkButton}>
        {strings.security.title}
      </Link>
      <button type="button" className={secondaryButton} onClick={() => void logout(qc, navigate)}>
        {strings.logout}
      </button>
    </AuthLayout>
  );
}
