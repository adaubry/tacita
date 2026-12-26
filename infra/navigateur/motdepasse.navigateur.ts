import { randomUUID } from "node:crypto";

import { expect, test, type BrowserContext } from "@playwright/test";

import { compte, connecter, inscrire, ouvrir } from "./parcours";

const jetonAccepte = async (contexte: BrowserContext, jeton: string) =>
  (
    await contexte.request.get("/_matrix/client/v3/account/whoami", {
      headers: { Authorization: `Bearer ${jeton}` },
    })
  ).status();

/**
 * Changer son mot de passe est le geste de qui craint une intrusion : il doit fermer les
 * accès déjà ouverts, pas seulement en empêcher de nouveaux.
 */
test("changer son mot de passe déconnecte les autres appareils, et eux seuls", async ({ browser }) => {
  const alice = await inscrire(browser, "alice");
  const autre = await ouvrir(browser);
  await connecter(autre.page, alice);
  await expect(autre.page.getByRole("navigation")).toBeVisible({ timeout: 60_000 });

  const { accessToken: ici } = await compte(alice.page);
  const { accessToken: ailleurs } = await compte(autre.page);
  expect(await jetonAccepte(autre.contexte, ailleurs)).toBe(200);

  const motDePasse = `phrase-${randomUUID()}`;
  await alice.page.goto("/profil");
  await alice.page.getByText("Mot de passe", { exact: true }).click();
  await alice.page.getByLabel("Clé de récupération").fill(alice.cle);
  await alice.page.getByLabel("Nouveau mot de passe").fill(motDePasse);
  await alice.page.getByLabel("Confirmez le mot de passe").fill(motDePasse);
  await alice.page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(alice.page.getByText(/Vos autres appareils sont déconnectés/)).toBeVisible();

  expect(await jetonAccepte(autre.contexte, ailleurs), "l'autre appareil garde son accès").toBe(401);
  await expect(autre.page.getByRole("heading", { name: "Connectez-vous" })).toBeVisible();
  expect(await jetonAccepte(alice.contexte, ici), "cet appareil a été déconnecté aussi").toBe(200);
});
