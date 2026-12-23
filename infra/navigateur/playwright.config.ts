import { defineConfig, devices } from "@playwright/test";

/**
 * Les promesses de sécurité, tenues ou non **dans un vrai navigateur** et contre un vrai
 * Synapse. Hors de `pnpm test` : il faut une pile debout (voir README.md).
 */
const executable = process.env.NAVIGATEUR_EXECUTABLE;

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.navigateur.ts",
  // Vraie crypto, vrais comptes : les minutes comptent autrement que sur des mocks.
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  // Une promesse de sécurité tenue une fois sur deux n'est pas tenue.
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.NAVIGATEUR_URL ?? "https://chat.example.org",
    // Le certificat de la pile de test est auto-signé.
    ignoreHTTPSErrors: true,
    locale: "fr-FR",
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Pixel 7"],
        launchOptions: {
          ...(executable ? { executablePath: executable } : {}),
          // Sans lui, Chromium refuse le service worker d'une origine auto-signée.
          args: ["--ignore-certificate-errors"],
        },
      },
    },
    { name: "webkit", use: { ...devices["iPhone 15"] } },
  ],
});
