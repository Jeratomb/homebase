import type { ComponentType } from "react";

export type ClientModule = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  path: `/${string}`;
  navOrder: number;
  component: ComponentType;
};
