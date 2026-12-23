import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Les gestes d'une personne, par l'interface et elle seule : un raccourci par le SDK
 * prouverait le SDK, pas ce que le produit en fait.
 */
export interface Personne {
  identifiant: string;
  motDePasse: string;
  cle: string;
  contexte: BrowserContext;
  page: Page;
}

export const unique = (prefixe: string): string =>
  `${prefixe}${randomUUID().replace(/-/g, "").slice(0, 10)}`;

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });

/** Un navigateur neuf : son propre stockage, donc un appareil de plus. */
export async function ouvrir(browser: Browser): Promise<{ contexte: BrowserContext; page: Page }> {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  await page.goto("/");
  return { contexte, page };
}

async function lireCle(page: Page): Promise<string> {
  const affichee = page.getByTestId("cle-de-recuperation");
  await expect(affichee).toBeVisible({ timeout: 90_000 });
  return (await affichee.innerText()).replace(/\s+/g, "");
}

export async function inscrire(browser: Browser, prefixe: string): Promise<Personne> {
  const { contexte, page } = await ouvrir(browser);
  const identifiant = unique(prefixe);
  const motDePasse = `phrase-${randomUUID()}`;

  await bouton(page, "Créer un compte").click();
  await page.getByLabel("Identifiant").fill(identifiant);
  await page.getByLabel("Mot de passe").fill(motDePasse);
  await bouton(page, "Créer mon compte").click();

  await bouton(page, "Continuer").click({ timeout: 60_000 });
  const cle = await lireCle(page);
  await bouton(page, "J'ai sauvegardé ma clé").click();
  await finirAccueil(page);
  return { identifiant, motDePasse, cle, contexte, page };
}

/** Mène le parcours d'accueil à son terme, quel que soit le nombre d'étapes. */
async function finirAccueil(page: Page): Promise<void> {
  const suite = page
    .getByRole("button", { name: /^(Passer|Continuer|Ouvrir et écrire|Entrer dans l'application)$/ })
    .last();
  await expect(async () => {
    if (!(await champ(page).isVisible())) await suite.click({ timeout: 1_000 }).catch(() => {});
    await expect(champ(page)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 90_000 });
}

const champ = (page: Page) => page.getByRole("combobox", { name: "Message" });

export async function connecter(page: Page, qui: Pick<Personne, "identifiant" | "motDePasse">) {
  await page.getByLabel("Identifiant").fill(qui.identifiant);
  await page.getByLabel("Mot de passe").fill(qui.motDePasse);
  await bouton(page, "Se connecter").click();
}

/** Ce que l'app garde de sa session : l'identifiant complet et le jeton de ce compte de test. */
export function compte(page: Page): Promise<{ userId: string; accessToken: string }> {
  return page.evaluate(
    () =>
      new Promise((resoudre, rejeter) => {
        const base = indexedDB.open("tacita-session");
        base.onerror = () => rejeter(base.error);
        base.onsuccess = () => {
          const lue = base.result.transaction("credentials").objectStore("credentials").get("current");
          lue.onsuccess = () => {
            base.result.close();
            resoudre(lue.result);
          };
        };
      }),
  );
}

/** Alice ajoute Bob depuis son profil, Bob accepte : les deux sont dans la conversation. */
export async function relier(alice: Personne, bob: Personne): Promise<string> {
  const { userId } = await compte(bob.page);
  await alice.page.goto(`/profil/${encodeURIComponent(userId)}`);
  await bouton(alice.page, "Ajouter").click();
  await bouton(alice.page, "Message").click();
  await expect(champ(alice.page)).toBeVisible();

  await bob.page.goto("/amis/demandes");
  await bouton(bob.page, "Accepter").click();
  await expect(champ(bob.page)).toBeVisible();
  return new URL(alice.page.url()).searchParams.get("room")!;
}

export async function ecrire(page: Page, texte: string): Promise<void> {
  await champ(page).fill(texte);
  await bouton(page, "Envoyer").click();
}

export const message = (page: Page, texte: string) =>
  page.getByRole("log", { name: "Messages" }).getByText(texte, { exact: true });
