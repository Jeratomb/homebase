import type { MailMessage } from "./types";

type Tpl = Omit<MailMessage, "to">;

const IGNORE = "Wenn du das nicht angefordert hast, ignoriere diese Nachricht einfach.";

function codeMail(subject: string, purpose: string, code: string): Tpl {
  return {
    subject,
    text: [
      "Hallo,",
      "",
      `${purpose} Dein Code lautet:`,
      "",
      code,
      "",
      "Der Code ist 10 Minuten gültig.",
      IGNORE,
      "",
      "Dein Homebase-Team",
    ].join("\n"),
  };
}

const NOTICE_WHAT: Record<"password_login" | "password_reset" | "passkey_added" | "device_revoked", string> = {
  password_login: "Es gab eine Anmeldung mit Passwort bei deinem Homebase-Konto",
  password_reset: "Das Passwort deines Homebase-Kontos wurde zurückgesetzt",
  passkey_added: "Bei deinem Homebase-Konto wurde ein Passkey hinzugefügt",
  device_revoked: "Bei deinem Homebase-Konto wurde ein Gerät abgemeldet",
};

const NOTICE_SUBJECT: Record<keyof typeof NOTICE_WHAT, string> = {
  password_login: "Neue Anmeldung bei Homebase",
  password_reset: "Dein Homebase-Passwort wurde zurückgesetzt",
  passkey_added: "Neuer Passkey bei Homebase",
  device_revoked: "Gerät bei Homebase abgemeldet",
};

export const mailTemplates = {
  registerCode: (code: string): Tpl =>
    codeMail("Dein Homebase-Bestätigungscode", "Willkommen bei Homebase! Du möchtest ein Konto anlegen.", code),

  loginCode: (code: string): Tpl =>
    codeMail("Dein Homebase-Anmeldecode", "Du möchtest dich bei Homebase anmelden.", code),

  elevateCode: (code: string): Tpl =>
    codeMail("Homebase: Sicherheitsbestätigung", "Für diese Aktion in Homebase brauchen wir eine Bestätigung.", code),

  alreadyRegistered: (loginUrl: string): Tpl => ({
    subject: "Homebase: Du hast schon ein Konto",
    text: [
      "Hallo,",
      "",
      "für diese E-Mail-Adresse besteht bereits ein Homebase-Konto. Du kannst dich hier anmelden:",
      "",
      loginUrl,
      "",
      "Falls du dein Passwort vergessen hast, kannst du es auf der Anmeldeseite zurücksetzen.",
      IGNORE,
      "",
      "Dein Homebase-Team",
    ].join("\n"),
  }),

  passwordReset: (resetUrl: string): Tpl => ({
    subject: "Homebase: Passwort zurücksetzen",
    text: [
      "Hallo,",
      "",
      "du hast das Zurücksetzen deines Homebase-Passworts angefordert. Mit diesem Link legst du ein neues Passwort fest:",
      "",
      resetUrl,
      "",
      "Der Link ist 30 Minuten gültig.",
      IGNORE,
      "",
      "Dein Homebase-Team",
    ].join("\n"),
  }),

  notice: (kind: keyof typeof NOTICE_WHAT, deviceLabel: string): Tpl => ({
    subject: NOTICE_SUBJECT[kind],
    text: [
      "Hallo,",
      "",
      `${NOTICE_WHAT[kind]}.`,
      `Gerät: ${deviceLabel}`,
      "",
      ...(kind === "password_reset"
        ? [
            "Deine Passkeys bleiben beim Zurücksetzen bestehen. Prüfe in Homebase unter „Sicherheit“,",
            "ob alle Passkeys und angemeldeten Geräte zu dir gehören, und entferne unbekannte.",
            "",
          ]
        : []),
      "Warst du das nicht? Dann setze sofort dein Passwort zurück (Passwort zurücksetzen auf der Anmeldeseite)",
      "und prüfe die Geräte in den Sicherheitseinstellungen von Homebase.",
      "",
      "Dein Homebase-Team",
    ].join("\n"),
  }),
};
