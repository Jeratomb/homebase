import type { KindedMailer } from "./types";

/** Local development only: prints subject and text (including codes). Never prints the recipient. */
export function createConsoleMailer(): KindedMailer {
  return {
    kind: "console",
    send(msg) {
      console.info(`[mail:dev] ${msg.subject}\n${msg.text}`);
      return Promise.resolve();
    },
  };
}
