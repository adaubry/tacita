import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

import { connecter, ecrire, inscrire, message, ouvrir, relier, unique } from "./parcours";

/**
 * « Un changement d'identité bloque l'envoi. » Bob perd sa clé et repart d'une neuve, par
 * l'écran prévu pour ça : pour Alice, c'est indiscernable de quelqu'un qui prendrait sa
 * place. Rien ne doit partir avant qu'elle l'ait confirmé.
 */
test("rien ne part vers une identité changée tant qu'elle n'est pas confirmée", async ({ browser }) => {
  const alice = await inscrire(browser, "alice");
  const bob = await inscrire(browser, "bob");
  await relier(alice, bob);
  const avant = unique("avant");
  await ecrire(alice.page, avant);
  await expect(message(bob.page, avant)).toBeVisible();

  // Un mot de passe changé : un appareil neuf demande alors la clé, que Bob dit avoir perdue.
  const motDePasse = `phrase-${randomUUID()}`;
  await bob.page.goto("/profil");
  await bob.page.getByText("Mot de passe", { exact: true }).click();
  await bob.page.getByLabel("Clé de récupération").fill(bob.cle);
  await bob.page.getByLabel("Nouveau mot de passe").fill(motDePasse);
  await bob.page.getByLabel("Confirmez le mot de passe").fill(motDePasse);
  await bob.page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(bob.page.getByText("Mot de passe changé")).toBeVisible();

  const { page: neuf } = await ouvrir(browser);
  await connecter(neuf, { identifiant: bob.identifiant, motDePasse });
  await neuf.getByRole("button", { name: "Je n'ai plus ma clé" }).click({ timeout: 60_000 });
  await neuf.getByRole("button", { name: "Créer une nouvelle clé" }).click();
  await neuf.getByRole("button", { name: "J'ai sauvegardé ma clé" }).click({ timeout: 90_000 });
  await expect(neuf.getByRole("navigation")).toBeVisible();

  const bandeau = alice.page.getByText(/^La clé de sécurité de .* a changé$/);
  await expect(bandeau).toBeVisible();
  await expect(bandeau).toContainText(`@${bob.identifiant}`);

  const partis: string[] = [];
  alice.contexte.on("request", (requete) => {
    if (/\/(send|sendToDevice)\/m\.room\.encrypted\//.test(requete.url())) partis.push(requete.url());
  });
  const retenu = unique("retenu");
  await ecrire(alice.page, retenu);
  await expect(alice.page.getByText("Non envoyé : la clé de sécurité d'un membre a changé.")).toBeVisible();
  // Assez pour qu'une reprise automatique se trahisse.
  await alice.page.waitForTimeout(5_000);
  expect(partis, "un message ou une clé est parti avant la confirmation").toEqual([]);

  await alice.page.getByRole("button", { name: "Vérifier" }).click();
  await alice.page.getByRole("button", { name: "C'est bien elle ou lui" }).click();
  await expect(bandeau).toBeHidden();
  await expect.poll(() => partis.length).toBeGreaterThan(0);

  await neuf.getByRole("navigation").waitFor();
  await neuf.getByText(alice.identifiant).first().click();
  await expect(message(neuf, retenu)).toBeVisible();
});
