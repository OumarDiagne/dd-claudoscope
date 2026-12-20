# Première tranche verticale : `dead-import` de bout en bout

Ce fichier décrit le déroulé, étape par étape, de la première tranche verticale de Claudoscope. Il sert de plan d'implémentation et de base pour rédiger les specs. Le [design doc](design-doc.md) reste la référence (§3.4 pour la tranche, §6 pour les gates) ; en cas de divergence, c'est lui qui prime.

## Objet et cible

La tranche livre la règle `dead-import` de bout en bout : un utilisateur lance `claudoscope` dans son dépôt et obtient la liste de ses imports `@chemin` qui ne mènent à aucun fichier, avec le code de retour qui va avec.

Pourquoi cette règle d'abord : c'est la seule qui traverse toutes les frontières (lecture du disque, parsing, résolution de chemins, `exists`, rendu, code de retour) et qui produit un code 1. Les autres règles (`max-lines`, `dead-link`, `secret`) viendront ensuite, une fois ce chemin éprouvé.

**Cible (gate 1 du design doc, §6)** :
- sur la fixture « import mort », les sorties texte et JSON correspondent aux snapshots et le code vaut 1 ;
- sur la fixture saine, le code vaut 0 ;
- ni un import entre backticks, ni une adresse e-mail, ni un import en commentaire HTML ne sont signalés ;
- `--inconnu` donne le code 2.

**Livrable** : les deux tarballs issus de `pnpm -r pack`, installés ensemble dans un dossier vierge, sans publication.

## Invariants applicables

Ils sont détaillés dans [.claude/rules/claudoscope-core.md](.claude/rules/claudoscope-core.md). Ceux qui comptent pour cette tranche :

- **Pureté de `core`** (1, 2) : aucune entrée-sortie, aucun module `node:*`, aucune dépendance vers le CLI.
- **Déterminisme** (3) : tri par unités de code, chemins en `/`, existence vérifiée en respectant la casse sur tous les OS.
- **Lecture seule** (5) : le dépôt analysé n'est jamais modifié.
- **Chemins hors dépôt** (10) : jamais transmis à `exists`.
- **Codes de retour** (8) : 1 si et seulement si un constat atteint le seuil, 2 pour une erreur d'usage ou une exception interne, 0 sinon.
- **Formats** (9) : le texte et le JSON sont des contrats protégés par snapshot.

## Méthode

- Le `core` d'abord, car son contrat `lint({ files, exists })` est figé et il se teste en mémoire, sans disque ni CLI. Ensuite le CLI, puis le livrable.
- Chaque étape se termine sur `pnpm verify` vert et un commit sur `main`.
- Les fixtures de bout en bout sont écrites dans un dossier temporaire pendant le test, jamais commitées.

## Avancement

| Étape | Contenu | État |
|---|---|---|
| A1 | Chemins POSIX | fait (`08194b4`) |
| A2 | Parsing et normalisation | fait (`788753a`) |
| A3 | Règle, `lint()`, `isTargetFile` | fait (`dee5f96`) |
| B | Disque côté CLI | fait (`960c563`) |
| C | Branchement et sortie | fait (`155f5a5`) |
| D | Livrable (tarballs) | fait et vérifié, sans commit de code |

La tranche est terminée : la prochaine étape est la phase 2 des gates (`max-lines`, `dead-link`, `--fail-on`).

## Étape A : le cœur pur (`packages/core`)

Tout se teste en mémoire, avec des chaînes et un `exists` factice.

### A1. Module de chemins (`paths.ts`)

Réimplémente en POSIX pur ce que `node:path` ferait, puisqu'il est interdit dans `core`.

- `dirname(path)` : dossier d'un fichier, `""` pour la racine.
- `isOutsideRepo(spec)` : chemin absolu, lettre de lecteur, `\` initial ou `~/`.
- `resolveInRepo(fromFile, spec)` : résout par rapport au fichier qui contient l'import, normalise `.`, `..` et les `/` répétés, garde la casse. Renvoie `undefined` quand il n'y a rien à vérifier : chemin hors dépôt, remontée au-dessus de la racine, ou résultat qui désigne la racine.

**Jalon** : tests unitaires verts sur les chemins relatifs, les remontées et les chemins hors dépôt.

### A2. Parsing minimal (`parse.ts`, `source.ts`)

Le parsing doit suffire aux règles de la tranche, sans anticiper les suivantes.

- `normalize(content)` : retire le BOM, ramène CRLF et CR isolé à LF. Vit dans `core`, le CLI passe le contenu brut.
- `textZones(source)` : zones de texte ordinaire, avec leurs bornes dans le source brut. Exclut le code (inline, délimité, indenté) et le HTML, commentaires compris, que Claude Code retire avant l'injection. S'appuie sur `mdast-util-from-markdown`, première dépendance de `core`.
- `positionAt(source, offset)` : conversion d'un décalage en ligne et colonne (1-indexées, en unités UTF-16).

Les bornes se lisent dans le source brut et non dans la `value` des nœuds, déjà transformée (échappements, entités).

**Jalon** : tests unitaires verts sur les zones exclues, les échappements et les positions.

### A3. Règle, orchestration, sélection des fichiers

- **Modèle de règle** (`types.ts`) : `{ id, severity, docs, check(ctx) }`, avec un `check` pur. Les types vivent à part pour éviter un cycle avec les règles.
- **`dead-import`** (`rules/dead-import.ts`, gravité `error`) : un `@` ouvre un import en début de texte ou après une espace, ce qui écarte les adresses e-mail. Le chemin court jusqu'à la prochaine espace ; `\ ` y échappe une espace ; l'ancre `#…` est retirée ; un chemin entre guillemets n'est pas un import.
- **`lint()`** : normalise, parse, applique les règles du registre `RULES` et trie les constats par chemin, ligne, colonne puis règle, par unités de code.
- **`isTargetFile(path)`** : `CLAUDE.md` à la racine, dans `.claude/` ou dans un sous-dossier, casse exigée.

**Jalon** : une fixture saine donne `[]`, une fixture fautive donne le constat attendu avec sa position ; CRLF, BOM et LF donnent les mêmes constats.

## Étape B : le disque côté CLI (`packages/cli`)

Module `repo.ts`, qui reste en lecture seule.

- `discoverFiles(root)` : trouve les `CLAUDE.md` sans suivre les liens symboliques et sans parcourir `.git` ni `node_modules`.
- `loadRepo(root)` : lit le contenu brut en UTF-8 et fournit `exists`.
- `exists(path)` : compare chaque segment au nom exact listé dans le dossier, donc sensible à la casse même sous Windows. Un dossier n'est pas un fichier : `@docs/` est signalé.
- `RepoError` : chemin absent, qui n'est pas un dossier, ou illisible. Elle devient le code 2 à l'étape C.

**Jalon** : tests verts sur des dépôts temporaires, dont `Docs/a.md` faux quand le fichier est `docs/a.md`.

## Étape C : branchement et sortie (`packages/cli`)

Faite (`155f5a5`). Elle relie `loadRepo` et `lint` dans `run`.

- **Arguments** : `claudoscope [chemin]` (dossier courant par défaut) et `--format text|json` (`text` par défaut), en plus de `--help` et `--version`.
- **Rendu texte** : sans couleur, une ligne par constat (`chemin:ligne:colonne  gravité  règle  message`), puis un bilan `N erreur(s), M avertissement(s)`.
- **Rendu JSON** : le tableau `Finding[]` trié, avec un ordre des clés et une indentation fixes.
- **Codes de retour** : 1 si au moins un constat est une erreur, 2 pour un argument invalide, un chemin illisible ou une exception interne, 0 sinon.
- **Snapshots** : les formats texte et JSON sont figés par snapshot (invariant 9).

**Jalon** : le gate 1 du design doc passe : fixture « import mort » à 1, fixture saine à 0, les trois non-imports ignorés, `--inconnu` à 2.

## Étape D : le livrable

- `pnpm -r pack` produit les deux tarballs (`core` et CLI).
- Dans un dossier vierge, `npm install ./core.tgz ./cli.tgz` puis `npx claudoscope` reproduisent les snapshots.
- Le CLI seul ne suffit pas : il chercherait `core` sur un registre. La publication reste une action humaine et ne fait pas partie de la tranche.

**Jalon** : sortie identique aux snapshots depuis l'installation locale.

**Résultat (vérifié)** : les tarballs ne contiennent que `dist`, `LICENSE` et `package.json`, et `workspace:*` y est devenu `0.0.0`. Installés dans un dossier vierge, `npx claudoscope` donne le texte du snapshot et le code 1 sur la fixture fautive, `[]` et le code 0 sur la fixture saine, le code 2 pour `--inconnu`. L'installation a toutefois besoin du registre npm pour récupérer `mdast-util-from-markdown` et ses dépendances ; le critère « sans réseau » du gate 6 n'est donc pas démontré (il faudrait un cache npm rempli) et reste pour la phase 6.

## Hors périmètre de cette tranche

À ne pas ajouter ici, même si cela paraît utile :

- `max-lines`, `dead-link` et l'option `--fail-on` (phase 2 des gates) ;
- `secret` (phase 3) ;
- les tests de déterminisme CRLF et casse sous Windows, la couverture à 90 %, le dogfooding à la racine, la distribution (phases 4 à 6) ;
- tout ce que le design doc range dans les non-objectifs : autres fichiers (`settings.json`, `.mcp.json`…), fichier de configuration, auto-fix, sortie SARIF ou colorée, réseau ou LLM.

## Points ouverts à surveiller

- **Mentions `@nom` dans le texte courant** : `@alice` est lu comme un import vers un fichier `alice`, donc signalé. C'est fidèle à la règle du design doc, mais cela peut être bruyant. Le dogfooding (phase 5) dira s'il faut l'ajuster.
- **Retrait de l'ancre pour les imports** : le design doc ne le précise que pour les liens `.md`. Il est appliqué aux imports pour éviter un faux positif sur `@a.md#x` ; à confirmer contre le comportement réel de Claude Code.
- **Commentaire HTML qui traverse une ligne vide** : CommonMark ne le lit pas comme un commentaire, alors que Claude Code le retire. Cas rare, non traité.
- **Messages de `parseArgs` en anglais** : pour une option inconnue, le message vient de Node (`Unknown option '--inconnu'…`), alors que les messages du projet sont en français. À traduire, par exemple en phase 2 avec l'arrivée de `--fail-on`.
