import type { InputHTMLAttributes, ReactNode } from "react";
import { PageContainer } from "@/core/ui/PageContainer";

export const primaryButton =
  "w-full rounded-md bg-primary px-4 py-3 font-medium text-primary-contrast disabled:opacity-50";
export const secondaryButton = "w-full rounded-md border border-border px-4 py-3 font-medium text-text disabled:opacity-50";
export const linkButton = "text-primary underline";

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PageContainer>
      <div className="mx-auto max-w-md space-y-4 rounded-lg border border-border bg-surface p-6">
        <h1 className="text-lg font-semibold text-text">{title}</h1>
        {children}
      </div>
    </PageContainer>
  );
}

export function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block space-y-1 text-sm text-text-muted">
      <span>{label}</span>
      <input className="w-full rounded-md border border-border bg-bg px-3 py-2 text-base text-text" {...props} />
    </label>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-danger">
      {children}
    </p>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <p className="text-sm text-text-muted">{children}</p>;
}
