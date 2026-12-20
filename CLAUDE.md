# Claudoscope

Claudoscope est un linter déterministe, local et hors ligne pour les fichiers `CLAUDE.md` d'un dépôt.
Ce fichier guide le travail dans ce dépôt. Il reprend les chapitres du [design doc](design-doc.md), qui reste la référence complète (périmètre, règles, gates), et n'en garde que ce qui sert au quotidien.

## 1. Contexte

Claude Code charge automatiquement les `CLAUDE.md` d'un dépôt dans le contexte du modèle. Claudoscope y détecte les imports et les liens morts, les fichiers trop longs et les secrets commités, sans réseau ni LLM.

**État du projet** : la phase 0 (socle) est terminée. `lint()` renvoie encore une liste vide, et le CLI ne connaît que `--help` et `--version`. La prochaine étape est la tranche `dead-import` de bout en bout, décrite dans les gates du design doc (§6).

## 2. Objectifs / Non-objectifs

La v1 analyse `./CLAUDE.md`, `./.claude/CLAUDE.md` et les `CLAUDE.md` des sous-dossiers, avec quatre règles : `max-lines` et `dead-link` (avertissements), `dead-import` et `secret` (erreurs). Elle cible Windows et Node 24.

Ne rien ajouter en v1 qui figure dans les non-objectifs du design doc, même si cela paraît utile : analyse d'autres fichiers (`settings.json`, `.mcp.json`, `.claude/rules/`…), fichier de configuration, auto-fix, sortie SARIF ou colorée, accès réseau ou LLM.

## 3. Design

### Surface produit

`claudoscope [chemin]` analyse le dépôt indiqué, ou le dossier courant par défaut. Les options prévues sont `--max-lines <n>`, `--format text|json`, `--fail-on error|warn`, `--help` et `--version` ; seules les deux dernières existent pour l'instant. Les codes de retour sont fixés par l'invariant 8.

### Prérequis et stack

- Node 24 ou supérieur : la version est fixée dans `.node-version`, et `engine-strict=true` dans `.npmrc` refuse une version plus ancienne.
- pnpm, activé par corepack (`corepack enable pnpm`) ; sa version est figée dans le champ `packageManager`.
- TypeScript compilé par `tsc -b`, tests avec Vitest, lint et formatage avec Biome.

### Architecture en frontières

Le dépôt est un monorepo pnpm à deux paquets, complété par un dossier de tests transverses :

- `packages/core` contient uniquement des fonctions pures. Il reçoit `{ files, exists }` et renvoie une liste `Finding[]` triée.
- `packages/cli` gère les arguments (`parseArgs` de `node:util`), la lecture du disque, le rendu texte et JSON, et le code de retour.
- `test/` contient les tests d'architecture, qui vérifient les invariants du chapitre 4.

### Fonctionnement du socle

- **Tests sans compilation préalable.** Les tests importent `@oumardiagne/claudoscope-core` directement depuis `packages/core/src`, grâce à un alias déclaré à deux endroits : `vitest.config.ts` et `paths` dans `tsconfig.test.json`.
- **Vérification des types en deux temps.** `pnpm typecheck` lance d'abord `tsc -b` sur les sources (références de projet core → cli), puis `tsc -p tsconfig.test.json` sur les tests, sans émettre de fichiers.
- **Couverture.** Le seuil de 90 % des lignes ne mesure que `packages/core/src`.
- **Pureté de `core`, verrouillée trois fois.** Trois protections indépendantes gardent cette frontière : l'override Biome `noNodejsModules` sur `packages/core/**`, l'option `types: []` de `packages/core/tsconfig.json`, et `test/architecture.test.ts` (aucun builtin Node, ni `process` ni `Buffer`, aucun import du CLI). Si un verrou saute, il faut corriger le code, jamais affaiblir le verrou.
- **Modèle du CLI.** `run(argv, io)`, dans `packages/cli/src/main.ts`, reçoit ses sorties par injection et renvoie le code de retour ; `bin.ts` se contente de fixer `process.exitCode`. Les tests du CLI appellent donc `run` avec le helper `capture()`, sans lancer de processus.
- **Versions synchronisées.** `packages/core/package.json`, `packages/cli/package.json` et `packages/cli/src/version.ts` changent toujours ensemble ; deux tests vérifient qu'ils concordent.
- **Distribution.** Les deux tarballs s'installent ensemble, car le CLI seul chercherait `core` sur un registre. Sur GitHub Packages, `core` est publié avant le CLI, parce que `workspace:*` devient une version exacte au moment du `pack`. La publication reste une action humaine.

### Commandes

- `pnpm verify` lance le lint, les types, les tests et la couverture, comme la CI (Windows, Node 24). À lancer avant tout commit.
- `pnpm test` lance les tests seuls, et `pnpm build` compile avec `tsc -b`.
- Pour un seul fichier de test : `pnpm vitest run packages/cli/test/cli.test.ts` ; pour un seul test, par son nom : `pnpm vitest run -t "option inconnue"`.
- `pnpm lint` vérifie sans rien modifier ; `pnpm format` applique les corrections de Biome.
- `pnpm claudoscope [options]` recompile puis lance le CLI.
- `pnpm -r pack` produit les deux tarballs (`core` et CLI) ; le script `prepack` recompile d'abord avec `tsc -b --force`.

## 4. Invariants d'architecture

Ces règles ne doivent jamais être enfreintes.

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

## 5. Conventions

- **Chemins** : `core` réimplémente la manipulation de chemins en POSIX pur, puisque `node:path` lui est interdit.
- **Imports** : ils se lisent dans le source brut, aux positions données par mdast, et non dans la valeur des nœuds texte.
- **Fixtures** : les dépôts de test de bout en bout sont écrits dans un dossier temporaire pendant le test, et les faux secrets sont assemblés par concaténation. Aucun `CLAUDE.md` fautif ni motif de secret écrit en toutes lettres ne doit vivre dans le dépôt.
- **Format** : LF partout (`.gitattributes` et Biome), 2 espaces, guillemets doubles, largeur 100. Biome ignore les fichiers `*.md`.
- **Langue** : le code, les messages et la documentation sont en français.
