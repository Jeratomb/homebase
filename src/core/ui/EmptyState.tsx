import { PageContainer } from "./PageContainer";

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <PageContainer>
      <div className="rounded-lg border border-border bg-surface p-6 text-center">
        <h1 className="text-lg font-semibold text-text">{title}</h1>
        <p className="mt-2 text-text-muted">{text}</p>
      </div>
    </PageContainer>
  );
}
