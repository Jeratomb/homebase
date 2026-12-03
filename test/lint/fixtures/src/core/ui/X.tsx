export function X({ s }: { s: string }) {
  return <div dangerouslySetInnerHTML={{ __html: s }} />;
}
