import { expect, test, type BrowserContext } from "@playwright/test";

import { compte, ecrire, inscrire, message, relier, unique } from "./parcours";

/**
 * « Rien ne part en clair. » On écoute **tout** ce que les deux navigateurs envoient, puis
 * on relit la conversation telle que le serveur la garde.
 *
 * Hors du test, et documenté dans THREAT_MODEL.md : les réactions, les épingles, les noms
 * et les tailles, que le serveur voit.
 */
function ecouter(contexte: BrowserContext): Buffer[] {
  const envois: Buffer[] = [];
  contexte.on("request", (requete) => {
    envois.push(Buffer.from(decodeURIComponent(requete.url())));
    const corps = requete.postDataBuffer();
    if (corps) envois.push(corps);
  });
  return envois;
}

/**
 * Les médias déposés. Chromium ne rend pas le corps d'un envoi de `Blob` : sans cette
 * seconde voie, un fichier parti en clair passait inaperçu. On note donc l'adresse que le
 * serveur attribue, pour lui redemander ce qu'il a reçu.
 */
function deposer(contexte: BrowserContext): Promise<string>[] {
  const adresses: Promise<string>[] = [];
  contexte.on("response", (reponse) => {
    if (reponse.request().method() === "POST" && reponse.url().includes("/_matrix/media/v3/upload")) {
      adresses.push(reponse.json().then(({ content_uri }: { content_uri: string }) => content_uri));
    }
  });
  return adresses;
}

/** Le mot tel quel, et sous les deux déguisements qui ne protègent rien. */
const contient = (envois: Buffer[], temoin: string): boolean => {
  // Le base64 dépend de l'alignement : on retire les bords qui en changent.
  const base64 = [0, 1, 2].map((decalage) =>
    Buffer.from("_".repeat(decalage) + temoin).toString("base64").slice(4, -4),
  );
  return envois.some((envoi) => [temoin, encodeURIComponent(temoin), ...base64].some((forme) => envoi.includes(forme)));
};

test("texte, modification et fichier ne quittent l'appareil que chiffrés", async ({ browser }) => {
  const alice = await inscrire(browser, "alice");
  const bob = await inscrire(browser, "bob");
  const envois = [...[alice, bob].map(({ contexte }) => ecouter(contexte))];
  const depots = deposer(alice.contexte);
  const salon = await relier(alice, bob);

  const texte = unique("texte");
  const corrige = unique("corrige");
  const contenuFichier = unique("contenu");
  const nomFichier = `${unique("nom")}.txt`;

  await ecrire(alice.page, texte);
  await expect(message(bob.page, texte)).toBeVisible();

  // Modifier : l'appui long ouvre le menu du message.
  await expect(async () => {
    await message(alice.page, texte).hover();
    await alice.page.mouse.down();
    await alice.page.waitForTimeout(700);
    await alice.page.mouse.up();
    await alice.page.getByRole("button", { name: "Modifier" }).click({ timeout: 2_000 });
  }).toPass();
  await ecrire(alice.page, corrige);
  await expect(message(bob.page, corrige)).toBeVisible();

  await alice.page.getByLabel("Joindre des fichiers").setInputFiles({
    name: nomFichier,
    mimeType: "text/plain",
    buffer: Buffer.from(contenuFichier.repeat(50)),
  });
  await expect(bob.page.getByText(nomFichier)).toBeVisible();

  const tout = envois.flat();
  // L'écoute fonctionne : ce que le serveur a le droit de voir y est bien.
  expect(contient(tout, salon)).toBe(true);
  expect(tout.some((envoi) => envoi.includes("/send/m.room.encrypted/"))).toBe(true);

  for (const temoin of [texte, corrige, contenuFichier, nomFichier]) {
    expect(contient(tout, temoin), `« ${temoin} » est parti en clair`).toBe(false);
  }
  expect(tout.some((envoi) => envoi.includes("/send/m.room.message/"))).toBe(false);

  const { accessToken } = await compte(alice.page);
  const adresses = await Promise.all(depots);
  expect(adresses.length).toBeGreaterThan(0);
  for (const adresse of adresses) {
    const recu = await alice.contexte.request.get(
      `/_matrix/client/v1/media/download/${adresse.slice("mxc://".length)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    expect(recu.ok()).toBe(true);
    expect((await recu.body()).includes(contenuFichier), "le serveur a reçu le fichier en clair").toBe(false);
  }

  const reponse = await alice.contexte.request.get(
    `/_matrix/client/v3/rooms/${encodeURIComponent(salon)}/messages?dir=b&limit=100`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  expect(reponse.ok()).toBe(true);
  const { chunk } = (await reponse.json()) as { chunk: { type: string }[] };
  expect(chunk.filter(({ type }) => type === "m.room.encrypted").length).toBeGreaterThanOrEqual(3);
  expect(chunk.filter(({ type }) => type === "m.room.message")).toEqual([]);
  for (const temoin of [texte, corrige, contenuFichier, nomFichier]) {
    expect(JSON.stringify(chunk)).not.toContain(temoin);
  }
});
