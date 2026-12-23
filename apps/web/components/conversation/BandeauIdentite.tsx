"use client";

import type { Session } from "@tacita/client-core";
import { useCallback, useEffect, useState } from "react";

import { identifiantCourt } from "../../lib/identifiants";
import { Confirmation } from "../foundation/Confirmation";
import { Banner, Button } from "../foundation/primitives";

interface BandeauIdentiteProps {
  session: Session;
  roomId: string;
  /** Change à chaque événement du salon : un membre arrivé entre-temps est relu. */
  version: number;
  nomDe: (userId: string) => string;
  /** Plus aucune identité en attente : les envois retenus peuvent repartir. */
  onConfirmee: () => void;
}

/**
 * **La clé de sécurité d'un membre a changé.** Rien ne part tant que ce n'est pas confirmé
 * (`identitesChangees`, lu par la file d'envoi) ; ce bandeau dit pourquoi, et porte le seul
 * geste qui rouvre l'envoi. Il ne se ferme pas : l'écarter laisserait un envoi bloqué sans
 * explication.
 */
export function BandeauIdentite({ session, roomId, version, nomDe, onConfirmee }: BandeauIdentiteProps) {
  const [changees, setChangees] = useState<string[]>([]);
  const [ouvert, setOuvert] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState(false);

  const relire = useCallback(async () => {
    const lues = await session.identitesChangees(roomId);
    setChangees(lues);
    return lues;
  }, [session, roomId]);

  useEffect(() => {
    // Un magasin qui ne répond pas ne débloque rien : la file, elle, refuse d'envoyer.
    const lire = () => void relire().catch(() => {});
    lire();
    return session.surChangementIdentite(lire);
  }, [session, relire, version]);

  const userId = changees[0];
  if (userId === undefined) return null;
  const qui = `${nomDe(userId)} (${identifiantCourt(userId)})`;

  const confirmer = async () => {
    setEnCours(true);
    setEchec(false);
    try {
      await session.confirmIdentityOf(userId);
      setOuvert(false);
      if ((await relire()).length === 0) onConfirmee();
    } catch {
      setEchec(true);
    } finally {
      setEnCours(false);
    }
  };

  return (
    <>
      <Banner
        status="warning"
        title={`La clé de sécurité de ${qui} a changé`}
        description="Vos messages ne partent plus dans cette conversation tant que vous n'avez pas vérifié."
        endContent={<Button label="Vérifier" variant="secondary" onClick={() => setOuvert(true)} />}
      />
      <Confirmation
        ouvert={ouvert}
        titre="Est-ce bien cette personne ?"
        corps={
          (echec ? "La confirmation a échoué. Réessayez. " : "") +
          `C'est normal si ${qui} vient de réinitialiser sa clé de récupération. Demandez-le-lui de vive voix ou par un autre moyen, pas ici : sinon, quelqu'un d'autre pourrait lire vos messages.`
        }
        action="C'est bien elle ou lui"
        destructif={false}
        enCours={enCours}
        onConfirmer={() => void confirmer()}
        onAnnuler={() => setOuvert(false)}
      />
    </>
  );
}
