# Claudoscope

Linter déterministe, local et hors ligne pour les fichiers `CLAUDE.md` d'un dépôt.
Voir [design-doc.md](design-doc.md) pour le périmètre et l'architecture.

> État : les quatre règles de la v1 sont implémentées et le CLI fonctionne. Il reste la distribution (phase 6) : le paquet n'est pas encore publié, on le lance donc depuis le dépôt.

## Ce qu'il vérifie

Claudoscope analyse `./CLAUDE.md`, `./.claude/CLAUDE.md` et les `CLAUDE.md` des sous-dossiers.

| Règle | Gravité | Détecte |
|---|---|---|
| `dead-import` | erreur | un import `@chemin` qui ne mène à aucun fichier |
| `secret` | erreur | une clé ou un jeton connu écrit en clair (valeur toujours masquée) |
| `dead-link` | avertissement | un lien Markdown vers un `.md` inexistant |
| `max-lines` | avertissement | un fichier de plus de 200 lignes |

Le détail des messages et des codes de retour est dans [erreurs-et-codes.md](erreurs-et-codes.md).

## Utilisation

```text
claudoscope [chemin] [options]
```

`chemin` est le dossier du dépôt à analyser (le dossier courant par défaut).

| Option | Effet |
|---|---|
| `--max-lines <n>` | Seuil de la règle `max-lines` (200 par défaut) |
| `--format text\|json` | Format de la sortie (`text` par défaut) |
| `--fail-on error\|warn` | Gravité à partir de laquelle le code de retour vaut 1 (`error` par défaut) |
| `--help`, `--version` | Aide et version |

Exemple de sortie :

```text
CLAUDE.md:3:6  error  dead-import  Import mort : « @docs/absent.md » ne mène à aucun fichier (docs/absent.md).

1 erreur(s), 0 avertissement(s)
```

| Code | Sens |
|---|---|
| `0` | aucun constat n'atteint le seuil `--fail-on` |
| `1` | au moins un constat l'atteint |
| `2` | erreur d'usage ou erreur interne |

Les mêmes fichiers donnent toujours la même sortie, octet pour octet : l'outil ne fait aucun accès réseau, ne modifie rien dans le dépôt analysé et n'exécute rien de ce qu'il lit.

## Prérequis

- Node.js ≥ 24
- pnpm via corepack (`npm install -g corepack` puis `corepack enable pnpm`)

## Structure

- `packages/core` : fonctions pures (aucune entrée-sortie, aucun module `node:*`).
- `packages/cli` : binaire `claudoscope` (arguments, disque, rendu, code de retour).
- `test/` : tests d'architecture.

## Commandes de développement

| Commande         | Effet                                                 |
| ---------------- | ----------------------------------------------------- |
| `pnpm install`   | Installe les dépendances du workspace                 |
| `pnpm lint`      | Lint et vérification du formatage (Biome)             |
| `pnpm format`    | Corrige le formatage (Biome)                          |
| `pnpm typecheck` | Vérifie les types des sources et des tests            |
| `pnpm test`      | Lance les tests (vitest)                              |
| `pnpm coverage`  | Tests avec couverture (seuil de 90 % sur `core`)      |
| `pnpm build`     | Compile `core` puis `cli` dans leurs dossiers `dist/` |
| `pnpm verify`    | Lint, types, tests et couverture (comme la CI)        |
| `pnpm claudoscope [options]` | Recompile puis lance le CLI sur le dépôt courant |

Le dépôt s'applique ses propres règles : `pnpm claudoscope --fail-on warn` doit sortir avec le code 0, et la CI le vérifie.

## Pour aller plus loin

- [glossaire.md](glossaire.md) : les termes techniques expliqués simplement.
- [CLAUDE.md](CLAUDE.md) : les consignes de travail dans ce dépôt.
- [tranche-verticale.md](tranche-verticale.md), [phase-2.md](phase-2.md), [phase-3.md](phase-3.md), [phase-4-5.md](phase-4-5.md) : le suivi des phases.
