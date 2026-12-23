import { expect, test, type Page } from "@playwright/test";

import { compte, ecrire, inscrire, message, relier, unique } from "./parcours";

/**
 * « Se déconnecter efface tout. » On lit le stockage du navigateur comme le ferait
 * quelqu'un qui prend l'appareil après coup : toutes les bases, sans connaître leurs noms.
 */
interface Restes {
  bases: string[];
  temoins: string[];
}

function fouiller(page: Page, temoins: string[]): Promise<Restes> {
  return page.evaluate(async (cherches) => {
    const promesse = <T>(requete: IDBRequest<T>): Promise<T> =>
      new Promise((resoudre, rejeter) => {
        requete.onsuccess = () => resoudre(requete.result);
        requete.onerror = () => rejeter(requete.error);
      });
    const enTexte = async (valeur: unknown): Promise<string> => {
      if (valeur instanceof Blob) return new TextDecoder().decode(await valeur.arrayBuffer());
      if (valeur instanceof ArrayBuffer || ArrayBuffer.isView(valeur)) {
        return new TextDecoder().decode(valeur as ArrayBuffer);
      }
      if (valeur instanceof Map || valeur instanceof Set) return enTexte([...valeur]);
      if (Array.isArray(valeur)) return (await Promise.all(valeur.map(enTexte))).join("\n");
      if (valeur && typeof valeur === "object") return enTexte(Object.entries(valeur));
      return String(valeur);
    };

    const bases = (await indexedDB.databases()).map(({ name }) => name ?? "");
    const contenus: string[] = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    for (const nom of bases) {
      const base = await promesse(indexedDB.open(nom));
      for (const magasin of base.objectStoreNames) {
        const lu = base.transaction(magasin).objectStore(magasin);
        contenus.push(await enTexte(await promesse(lu.getAllKeys())));
        contenus.push(await enTexte(await promesse(base.transaction(magasin).objectStore(magasin).getAll())));
      }
      base.close();
    }
    for (const nom of await caches.keys()) {
      const cache = await caches.open(nom);
      for (const requete of await cache.keys()) {
        contenus.push(requete.url, await (await cache.match(requete))!.text());
      }
    }
    return { bases, temoins: cherches.filter((temoin) => contenus.some((texte) => texte.includes(temoin))) };
  }, temoins);
}

const clesDeChiffrement = ({ bases }: Restes) => bases.filter((nom) => nom.includes("matrix-sdk-crypto"));

test("après la déconnexion, l'appareil ne garde ni clé, ni message, ni note, ni contact", async ({
  browser,
}) => {
  const alice = await inscrire(browser, "alice");
  const bob = await inscrire(browser, "bob");
  await relier(alice, bob);
  const { userId: idBob } = await compte(bob.page);
  const { accessToken } = await compte(alice.page);

  const recu = unique("recu");
  const note = unique("note");
  await ecrire(bob.page, recu);
  await expect(message(alice.page, recu)).toBeVisible();

  await alice.page.goto(`/profil/${encodeURIComponent(idBob)}`);
  const champNote = alice.page.getByRole("textbox", { name: /^Note/ });
  await champNote.fill(note);

  const temoins = [recu, note, idBob, accessToken];
  // La fouille fonctionne : avant la déconnexion, tout y est.
  await expect(async () => {
    const avant = await fouiller(alice.page, temoins);
    expect(avant.temoins).toEqual(temoins);
    expect(clesDeChiffrement(avant)).not.toEqual([]);
  }).toPass();

  // Rechargé d'abord : aucun écran n'a rien ouvert depuis, c'est là que des restes échappent.
  await alice.page.goto("/profil");
  await alice.page.getByRole("button", { name: "Se déconnecter" }).click();
  await alice.page.getByRole("dialog").getByRole("button", { name: "Se déconnecter" }).click();
  await expect(alice.page.getByRole("heading", { name: "Connectez-vous" })).toBeVisible();

  const apres = await fouiller(alice.page, temoins);
  expect(clesDeChiffrement(apres), "des clés de chiffrement restent sur l'appareil").toEqual([]);
  expect(apres.temoins, "des données restent sur l'appareil").toEqual([]);

  // Et le jeton ne vaut plus rien côté serveur.
  const refus = await alice.contexte.request.get("/_matrix/client/v3/account/whoami", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(refus.status()).toBe(401);
});
