# Claudoscope

Linter déterministe, local et hors ligne pour les fichiers `CLAUDE.md` d'un dépôt.
Voir [design-doc.md](design-doc.md) pour le périmètre et l'architecture.

> État : socle technique (phase 0). Aucune règle d'audit n'est encore implémentée.

## Prérequis

- Node.js ≥ 24
- pnpm via corepack (`npm install -g corepack` puis `corepack enable pnpm`)

## Structure

- `packages/core` : fonctions pures (aucune entrée-sortie, aucun module `node:*`).
- `packages/cli` : binaire `claudoscope` (arguments, disque, rendu, code de retour).

## Commandes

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
| `pnpm claudoscope [options]` | Recompile puis lance le CLI (ex. `pnpm claudoscope --version`) |
