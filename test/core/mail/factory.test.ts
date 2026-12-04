import { afterEach, describe, expect, it, vi } from "vitest";
import { createMailer } from "@/core/mail/factory";

const msg = { to: "a@b.de", subject: "Betreff", text: "Text 123456" };

afterEach(() => vi.restoreAllMocks());

describe("createMailer", () => {
  it("selects SMTP when both values are set (no send)", () => {
    const m = createMailer({ SMTP_USER: "u@x.de", SMTP_PASS: "pw", APP_ORIGIN: "https://x.workers.dev" });
    expect(m.kind).toBe("smtp");
  });

  it("selects console mailer without SMTP values on localhost and prints subject + text only", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const m = createMailer({ APP_ORIGIN: "http://localhost:5173" });
    expect(m.kind).toBe("console");
    await m.send(msg);
    const printed = info.mock.calls.flat().join(" ");
    expect(printed).toContain("Betreff");
    expect(printed).toContain("Text 123456");
    expect(printed).not.toContain("a@b.de");
  });

  it("falls back to console when only one SMTP value is set on localhost", () => {
    expect(createMailer({ SMTP_USER: "u", APP_ORIGIN: "http://localhost:5173" }).kind).toBe("console");
  });

  it("throws mail_not_configured on a non-localhost origin without SMTP values", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const m = createMailer({ APP_ORIGIN: "https://x.workers.dev" });
    await expect(m.send(msg)).rejects.toThrow("mail_not_configured");
    expect(info).not.toHaveBeenCalled();
  });

  it("only an exact http://localhost origin enables the console mailer", () => {
    for (const origin of ["http://localhost.evil.com", "http://localhost@evil.com", "https://localhost:5173", "http://127.0.0.1:5173", "not a url", ""]) {
      expect(createMailer({ APP_ORIGIN: origin }).kind).toBe("unconfigured");
    }
    expect(createMailer({ APP_ORIGIN: "http://localhost" }).kind).toBe("console");
  });
});
