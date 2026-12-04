export type MailMessage = { to: string; subject: string; text: string };

export interface Mailer {
  send(msg: MailMessage): Promise<void>;
}

/** Mailer with a type marker so the factory selection can be tested without sending. */
export type KindedMailer = Mailer & { readonly kind: "smtp" | "console" | "unconfigured" };
