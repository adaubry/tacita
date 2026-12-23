// `NOT_ENCRYPTED` est un contrat de passation vers le shard UI : c'est
// l'`errcode` que porte une entrée bloquée par, et l'UI doit le distinguer
// d'un échec réseau. Il était défini mais pas réexporté — le shard aurait dû
// recopier la chaîne en dur, ce qui n'est plus un contrat mais une coïncidence.
export {
  ABANDON_SANS_STATUT,
  backoffMs,
  BASE_BACKOFF_MS,
  createOutbox,
  IDENTITY_CHANGED,
  MAX_BACKOFF_MS,
  NOT_ENCRYPTED,
} from "./outbox";
export type { Outbox, OutboxOptions } from "./outbox";
export type { OutboxEntry, OutboxStatus, TeleversementEnAttente } from "./entry";
