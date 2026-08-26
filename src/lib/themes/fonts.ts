import { Fraunces, Karla } from "next/font/google";

/**
 * Client-facing faces, deliberately sharing nothing with the agent app.
 * There is no monospace here: in the admin UI mono means machine-truth, and a
 * document a client reads on their phone should not feel like a terminal.
 */
export const docDisplay = Fraunces({
  subsets: ["latin"],
  variable: "--font-doc-display",
  display: "swap",
});

export const docBody = Karla({
  subsets: ["latin"],
  variable: "--font-doc-body",
  display: "swap",
});
