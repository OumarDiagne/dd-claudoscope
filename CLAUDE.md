# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Claudoscope

Linter déterministe, local et hors ligne pour les fichiers `CLAUDE.md` d'un dépôt.
La référence complète (périmètre, règles, gates) est le [design doc](design-doc.md) ; ce fichier n'en garde que l'essentiel.

**État** : phase 0 (socle) terminée. `lint()` renvoie encore `[]` et le CLI ne connaît que `--help` et `--version`. Prochaine étape : la tranche `dead-import` de bout en bout (gates du design doc §6).

## Prérequis

- Node ≥ 24 (`.node-version` ; `engine-strict=true` dans `.npmrc` refuse une version plus ancienne).
- pnpm via corepack (`corepack enable pnpm`) ; sa version est figée dans le champ `packageManager`.

## Structure

- `packages/core` : fonctions pures. Entrée `{ files, exists }`, sortie `Finding[]` triée.
- `packages/cli` : arguments (`node:util` `parseArgs`), lecture du disque, rendu texte et JSON, code de retour.
- `test/` : tests d'architecture qui vérifient les invariants ci-dessous.

## Commandes

- `pnpm verify` : lint, types, tests et couverture, comme la CI (Windows, Node 24). À lancer avant tout commit.
- `pnpm test` : tests seuls. `pnpm build` : compilation `tsc -b`.
- Un seul fichier de test : `pnpm vitest run packages/cli/test/cli.test.ts` ; un seul test par son nom : `pnpm vitest run -t "option inconnue"`.
- `pnpm lint` vérifie seulement ; `pnpm format` applique les corrections Biome.
- `pnpm claudoscope [options]` : recompile puis lance le CLI.
- `pnpm -r pack` : produit les deux tarballs (`core` et CLI) ; le `prepack` recompile avec `tsc -b --force`.

## Fonctionnement du socle

- **Tests sans build** : les tests importent `@oumardiagne/claudoscope-core` directement depuis `packages/core/src`, grâce à un alias déclaré deux fois (`vitest.config.ts` et `paths` dans `tsconfig.test.json`).
- **Types** : `pnpm typecheck` lance `tsc -b` (sources, références de projet core → cli) puis `tsc -p tsconfig.test.json` (tests, sans émission).
- **Couverture** : le seuil de 90 % des lignes ne mesure que `packages/core/src`.
- **Pureté de `core`, verrouillée trois fois** : override Biome `noNodejsModules` sur `packages/core/**`, `types: []` dans `packages/core/tsconfig.json`, et `test/architecture.test.ts` (aucun builtin Node, ni `process` ni `Buffer`, aucun import du CLI). Si un verrou saute, corriger le code, jamais affaiblir le verrou.
- **Modèle du CLI** : `run(argv, io)` (`packages/cli/src/main.ts`) reçoit ses sorties injectées et renvoie le code de retour ; `bin.ts` se contente de fixer `process.exitCode`. Les tests du CLI appellent `run` avec le helper `capture()`, sans lancer de processus.
- **Versions** : `packages/core/package.json`, `packages/cli/package.json` et `packages/cli/src/version.ts` changent ensemble ; deux tests vérifient qu'ils concordent.
- **Distribution** : installer les deux tarballs ensemble (le CLI seul chercherait `core` sur un registre). Sur GitHub Packages, `core` est publié avant le CLI, car `workspace:*` devient une version exacte au `pack`. La publication reste une action humaine.

## Invariants (ne jamais les enfreindre)

1. `core` n'importe aucun module `node:*` et ne fait aucune entrée-sortie ; toutes les entrées-sorties vivent dans `cli`.
2. La dépendance va dans un seul sens : `cli` → `core`, jamais l'inverse.
3. Les mêmes fichiers donnent la même sortie octet pour octet sur tout OS : tri par unités de code (jamais `localeCompare`), chemins relatifs avec des `/`, existence vérifiée en respectant la casse.
4. Aucun accès réseau, et aucune exécution de code ou de commande provenant du dépôt analysé.
5. Lecture seule : l'outil ne crée, ne modifie ni ne supprime aucun fichier du dépôt analysé.
6. Un secret n'apparaît jamais en clair dans un constat ; le masquage se fait dans `core`.
7. Chaque règle a un `id` stable, une gravité, une documentation d'une ligne, une fonction `check` pure, une fixture saine et une fixture fautive ; ajouter une règle ne modifie aucune autre règle.
8. Code de retour : 1 si et seulement si un constat atteint le seuil `--fail-on` ; 2 pour une erreur d'usage ou toute exception interne ; 0 sinon.
9. Les formats texte et JSON sont des contrats protégés par snapshot : toute modification doit être volontaire.
10. Un chemin hors du dépôt n'est jamais vérifié.

## Conventions

- `core` réimplémente la manipulation de chemins en POSIX pur, puisque `node:path` lui est interdit.
- Les imports se lisent dans le source brut, aux positions données par mdast, pas dans la valeur des nœuds texte.
- Les fixtures de bout en bout sont écrites dans un dossier temporaire pendant le test, et les faux secrets sont assemblés par concaténation : aucun `CLAUDE.md` fautif ni motif de secret littéral dans le dépôt.
- Format : LF partout (`.gitattributes` et Biome), 2 espaces, guillemets doubles, largeur 100. Biome ignore les `*.md`.
- Le code, les messages et la documentation sont en français.
