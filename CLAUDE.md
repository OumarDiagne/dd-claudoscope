# Claudoscope

Claudoscope est un linter déterministe, local et hors ligne pour les fichiers `CLAUDE.md` d'un dépôt.
Ce fichier guide le travail dans ce dépôt. Il reprend les chapitres du [design doc](design-doc.md), qui reste la référence complète (périmètre, règles, gates), et n'en garde que ce qui sert au quotidien.

## 1. Contexte

Claude Code charge automatiquement les `CLAUDE.md` d'un dépôt dans le contexte du modèle. Claudoscope y détecte les imports et les liens morts, les fichiers trop longs et les secrets commités, sans réseau ni LLM.

**État du projet** : le socle (phase 0), la première tranche verticale (`dead-import` de bout en bout, détail dans [tranche-verticale.md](tranche-verticale.md)), la phase 2 des gates (`max-lines`, `dead-link` et `--fail-on`, détail dans [phase-2.md](phase-2.md)) la phase 3 (`secret`, détail dans [phase-3.md](phase-3.md)) et les phases 4 et 5 (déterminisme, couverture et dogfooding, détail dans [phase-4-5.md](phase-4-5.md)) sont terminés. `lint()` applique les quatre règles de la v1, et le CLI lit le dépôt, rend le texte ou le JSON et fixe le code de retour. Les messages et les codes de retour sont répertoriés dans [erreurs-et-codes.md](erreurs-et-codes.md). La phase 6 des gates du design doc (§6), la distribution, est préparée (détail dans [phase-6.md](phase-6.md)) : version `0.1.0`, tarballs vérifiés et installés hors ligne. Il reste la publication sur GitHub Packages, qui est une action humaine : ne jamais lancer `npm publish` ni `pnpm publish`, ni écrire un jeton dans un fichier du dépôt.

## 2. Objectifs / Non-objectifs

La v1 analyse `./CLAUDE.md`, `./.claude/CLAUDE.md` et les `CLAUDE.md` des sous-dossiers, avec quatre règles : `max-lines` et `dead-link` (avertissements), `dead-import` et `secret` (erreurs). Elle cible Windows et Node 24.

Ne rien ajouter en v1 qui figure dans les non-objectifs du design doc, même si cela paraît utile : analyse d'autres fichiers (`settings.json`, `.mcp.json`, `.claude/rules/`…), fichier de configuration, auto-fix, sortie SARIF ou colorée, accès réseau ou LLM.

## 3. Design

### Surface produit

`claudoscope [chemin]` analyse le dépôt indiqué, ou le dossier courant par défaut. Les options sont `--max-lines <n>` (200 par défaut), `--format text|json`, `--fail-on error|warn`, `--help` et `--version`. Les codes de retour sont fixés par l'invariant 8 (voir chapitre 4) : `--fail-on error` (défaut) ne fait échouer que sur une erreur, `--fail-on warn` fait aussi échouer sur un avertissement.

### Prérequis et stack

- Node 24 ou supérieur : la version est fixée dans `.node-version`, et `engine-strict=true` dans `.npmrc` refuse une version plus ancienne.
- pnpm, activé par corepack (`corepack enable pnpm`) ; sa version est figée dans le champ `packageManager`.
- TypeScript compilé par `tsc -b`, tests avec Vitest, lint et formatage avec Biome.

### Architecture en frontières

Le dépôt est un monorepo pnpm à deux paquets, complété par un dossier de tests transverses :

- `packages/core` contient uniquement des fonctions pures. Il reçoit `{ files, exists, maxLines? }` et renvoie une liste `Finding[]` triée.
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
- `pnpm claudoscope [options]` recompile puis lance le CLI. En développement, le lancer sans option ; avant un commit ou en CI, lancer `pnpm claudoscope --fail-on warn` et viser le code 0 (le dépôt s'applique à lui-même ses propres règles).
- `pnpm -r pack` produit les deux tarballs (`core` et CLI) ; le script `prepack` recompile d'abord avec `tsc -b --force`.

## 4. Invariants d'architecture

Les dix invariants, à ne jamais enfreindre, sont dans [.claude/rules/claudoscope-core.md](.claude/rules/claudoscope-core.md). Claude Code ne les charge que lorsqu'il travaille sur un fichier de `packages/core/` ou de `packages/cli/`.

## 5. Conventions

- **Chemins** : `core` réimplémente la manipulation de chemins en POSIX pur, puisque `node:path` lui est interdit.
- **Imports** : ils se lisent dans le source brut, aux positions données par mdast, et non dans la valeur des nœuds texte.
- **Fixtures** : les dépôts de test de bout en bout sont écrits dans un dossier temporaire pendant le test, et les faux secrets sont assemblés par concaténation. Aucun `CLAUDE.md` fautif ni motif de secret écrit en toutes lettres ne doit vivre dans le dépôt.
- **Format** : LF partout (`.gitattributes` et Biome), 2 espaces, guillemets doubles, largeur 100. Biome ignore les fichiers `*.md`.
- **Langue** : le code, les messages et la documentation sont en français.
