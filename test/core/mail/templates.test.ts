import { describe, expect, it } from "vitest";
import { mailTemplates } from "@/core/mail/templates";

const URL_RE = /https?:\/\/\S+/g;

const all = {
  registerCode: mailTemplates.registerCode("123456"),
  loginCode: mailTemplates.loginCode("123456"),
  elevateCode: mailTemplates.elevateCode("123456"),
  alreadyRegistered: mailTemplates.alreadyRegistered("https://app.example/login"),
  passwordReset: mailTemplates.passwordReset("https://app.example/reset#abc"),
  noticeLogin: mailTemplates.notice("password_login", "Chrome auf Windows"),
  noticeReset: mailTemplates.notice("password_reset", "Chrome auf Windows"),
  noticePasskey: mailTemplates.notice("passkey_added", "Chrome auf Windows"),
  noticeRevoked: mailTemplates.notice("device_revoked", "Chrome auf Windows"),
};

describe("mailTemplates", () => {
  it.each(Object.entries(all))("%s: subject <= 60, no HTML, mentions Homebase", (_n, m) => {
    expect(m.subject.length).toBeGreaterThan(0);
    expect(m.subject.length).toBeLessThanOrEqual(60);
    expect(m.text).not.toMatch(/<[a-z/!][^>]*>/i);
    expect(m.subject + m.text).toContain("Homebase");
  });

  it.each(["registerCode", "loginCode", "elevateCode"] as const)("%s contains the code and validity in German", (k) => {
    expect(all[k].text).toContain("123456");
    expect(all[k].text).toMatch(/10 Minuten/);
    expect(all[k].text).toMatch(/nicht (angefordert|du)|ignorier/i);
  });

  it("link templates contain exactly the given link and no other URL", () => {
    expect(all.alreadyRegistered.text.match(URL_RE)).toEqual(["https://app.example/login"]);
    expect(all.passwordReset.text.match(URL_RE)).toEqual(["https://app.example/reset#abc"]);
    expect(all.passwordReset.text).toMatch(/30 Minuten/);
  });

  it("code mails contain no links or tracking", () => {
    for (const k of ["registerCode", "loginCode", "elevateCode"] as const) {
      expect(all[k].text).not.toMatch(URL_RE);
    }
  });

  it("notice names the device and tells what to do", () => {
    for (const k of ["noticeLogin", "noticeReset", "noticePasskey", "noticeRevoked"] as const) {
      expect(all[k].text).toContain("Chrome auf Windows");
      expect(all[k].text).toMatch(/Sicherheitseinstellungen/);
      expect(all[k].text).not.toMatch(URL_RE);
    }
    expect(all.noticeLogin.text).toMatch(/Passwort zurücksetzen/);
  });

  it("reset notice points out that passkeys stay and should be checked", () => {
    expect(all.noticeReset.text).toMatch(/Passkeys bleiben/);
    expect(all.noticeReset.text).toMatch(/„Sicherheit“/);
    expect(all.noticeLogin.text).not.toMatch(/Passkeys bleiben/);
  });
});
