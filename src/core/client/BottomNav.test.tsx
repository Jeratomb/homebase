import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createAppRouter } from "./router";
import type { ClientModule } from "./types";

const Icon = () => <svg aria-hidden="true" />;
const mod = (id: string, navOrder: number): ClientModule => ({
  id,
  label: `Mod ${String(navOrder)}`,
  icon: Icon,
  path: `/${id}`,
  navOrder,
  component: () => <p>{`content ${id}`}</p>,
});

async function renderAt(modules: ClientModule[], url: string) {
  const router = createAppRouter(modules, createMemoryHistory({ initialEntries: [url] }));
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}

describe("BottomNav", () => {
  const modules = [mod("c", 3), mod("a", 1), mod("b", 2)];

  it("renders modules sorted by navOrder", async () => {
    await renderAt(modules, "/b");
    const nav = await screen.findByRole("navigation");
    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Mod 1",
      "Mod 2",
      "Mod 3",
    ]);
  });

  it("marks the active module", async () => {
    await renderAt(modules, "/b");
    const nav = await screen.findByRole("navigation");
    const current = within(nav).getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toBe("Mod 2");
  });

  it("redirects / to the lowest navOrder module", async () => {
    const router = await renderAt(modules, "/");
    expect(router.state.location.pathname).toBe("/a");
  });

  it("shows nothing but the container when no modules", async () => {
    await renderAt([], "/");
    const nav = await screen.findByRole("navigation");
    expect(within(nav).queryAllByRole("link")).toHaveLength(0);
    expect(screen.getByText("Noch keine Bereiche aktiviert.")).toBeTruthy();
  });

  it("shows a German not-found view for unknown paths", async () => {
    await renderAt(modules, "/does-not-exist");
    expect(await screen.findByText("Seite nicht gefunden.")).toBeTruthy();
  });
});

describe("createAppRouter registration", () => {
  it("throws on duplicate module ids", () => {
    const dup = { ...mod("a", 2), path: "/other" as const };
    expect(() => createAppRouter([mod("a", 1), dup])).toThrow(/duplicate module id/);
  });
  it("throws on duplicate module paths", () => {
    const dup = { ...mod("b", 2), path: "/a" as const };
    expect(() => createAppRouter([mod("a", 1), dup])).toThrow(/duplicate module path/);
  });
});
