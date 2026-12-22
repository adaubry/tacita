import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { asSession } from "@tacita/client-core/testing";
import { expect, it } from "vitest";

import { enregistrerEffacements } from "../lib/effacement";
import { ecrireCle, ecrireFondEcran, ecrireTheme, lireFondEcran, lireTheme } from "../lib/preferences";
import { ecrireNote, lireNote } from "../lib/notes";
import { ecrireRecents, lireRecents } from "../lib/recherche";

it("la déconnexion emporte les caches et les traces de contacts, pas les réglages", async () => {
  const idb = new IDBFactory();
  await ecrireRecents(idb, ["@bob:t"]);
  await ecrireFondEcran(idb, "!s", { type: "image/png", arrayBuffer: async () => new ArrayBuffer(1) } as Blob);
  await ecrireNote(idb, "@bob:t", "une note");
  await ecrireTheme(idb, "dark");
  await ecrireCle(idb, "mxc://t/a", "image", "tacita-images", "mxc");

  const wipes: (() => Promise<void> | void)[] = [];
  enregistrerEffacements(
    asSession({ client: {}, registerWipe: (_nom, wipe) => void wipes.push(wipe) }),
    idb,
  );
  for (const wipe of wipes) await wipe();

  expect(await lireRecents(idb)).toEqual([]);
  expect(await lireFondEcran(idb, "!s")).toBeUndefined();
  expect(await lireNote(idb, "@bob:t")).toBe("");
  expect(await lireTheme(idb)).toBe("dark");
  expect((await idb.databases()).map(({ name }) => name)).not.toContain("tacita-images");
});
