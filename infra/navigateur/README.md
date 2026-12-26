# Les promesses, dans un vrai navigateur

`pnpm test` prouve la logique, `npm run smoke` les paquets contre un vrai Synapse. Ici, c'est
**l'app telle qu'on l'utilise** : deux personnes, deux navigateurs, un vrai serveur.

| Fichier | Promesse |
| --- | --- |
| `clair.navigateur.ts` | texte, modification et fichier ne partent jamais en clair |
| `deconnexion.navigateur.ts` | la déconnexion efface clés, messages, notes et contacts |
| `identite.navigateur.ts` | un changement d'identité bloque l'envoi jusqu'à confirmation |
| `motdepasse.navigateur.ts` | changer son mot de passe déconnecte les autres appareils |

## Lancer

Il faut une pile **de test** debout, app web comprise. Chaque passage crée des comptes : ne
jamais viser le serveur que des gens utilisent.

```sh
pnpm --filter infra exec playwright install chromium webkit   # une fois
NAVIGATEUR_URL=https://chat.mon-test.fr pnpm navigateur --project=chromium
```

`NAVIGATEUR_EXECUTABLE` désigne un Chromium déjà installé.

## Règle

Un test de promesse ne vaut que s'il **échoue quand on retire la protection**. En ajouter un,
c'est aussi retirer la protection une fois, et vérifier qu'il rougit pour la bonne raison.

## Ce que ça ne prouve pas

- iOS : WebKit sur ordinateur n'est ni l'iPhone, ni une app installée.
- Les vocaux, les photos et les appels.
- Un serveur qui distribuerait une app modifiée (voir `THREAT_MODEL.md`).
