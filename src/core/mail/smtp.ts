import { WorkerMailer } from "worker-mailer";
import type { KindedMailer } from "./types";

export function createSmtpMailer(cfg: { user: string; pass: string }): KindedMailer {
  return {
    kind: "smtp",
    async send(msg) {
      const mailer = await WorkerMailer.connect({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        credentials: { username: cfg.user, password: cfg.pass },
        authType: "plain",
      });
      try {
        await mailer.send({
          from: { name: "Homebase", email: cfg.user },
          to: { email: msg.to },
          subject: msg.subject,
          text: msg.text,
        });
      } finally {
        await mailer.close().catch(() => {});
      }
    },
  };
}
