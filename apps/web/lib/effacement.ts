import type { Session } from "@tacita/client-core";

import { enregistrerWipeNotes } from "./notes";
import { viderDonneesPersonnelles } from "./preferences";

/** Médias reçus et images de profil : deux caches, refaits à la prochaine connexion. */
const CACHES = ["tacita-media-cache", "tacita-images"];

/** Résout même si la base est encore ouverte : elle part à la fermeture de sa connexion. */
const supprimer = (indexedDB: IDBFactory, nom: string): Promise<void> =>
  new Promise((resolve) => {
    const requete = indexedDB.deleteDatabase(nom);
    requete.onsuccess = requete.onerror = requete.onblocked = () => resolve();
  });

/**
 * Ce que l'interface garde sur l'appareil, et que la déconnexion doit emporter.
 *
 * Enregistré **avec la session** et non par l'écran qui écrit : un écran jamais ouvert
 * depuis le lancement n'aurait rien enregistré, et un écran fermé avait fermé sa base.
 */
export function enregistrerEffacements(session: Session, indexedDB: IDBFactory): void {
  for (const nom of CACHES) session.registerWipe(nom, () => supprimer(indexedDB, nom));
  enregistrerWipeNotes(session, indexedDB);
  session.registerWipe("interface", () => viderDonneesPersonnelles(indexedDB));
}
