# Claudoscope : design doc

*Version finale du 19/12/2026, amendée le 20/12/2026.*

## 1. Contexte

Claude Code charge automatiquement les fichiers `CLAUDE.md` versionnés dans un dépôt et les injecte dans le contexte du modèle à chaque session. Ces fichiers se dégradent sans que rien ne le signale :
- des imports `@…` ou des liens pointent vers des fichiers qui n'existent plus ;
- le fichier dépasse une longueur raisonnable (la doc officielle recommande moins de 200 lignes, car au-delà l'adhérence baisse) ;
- un secret est commité dans le fichier.

Claudoscope est un linter déterministe, local et hors ligne. Il détecte ces problèmes dans des dépôts connus, internes à une entreprise ou appartenant à des organisations reconnues.

## 2. Objectifs / Non-objectifs

**Objectifs v1**
- **Fichiers analysés** : `./CLAUDE.md`, `./.claude/CLAUDE.md` et les `CLAUDE.md` des sous-dossiers, soit les emplacements de projet définis par la doc officielle.
- **Quatre règles** :

  | Identifiant | Ce qu'elle signale | Gravité |
  |---|---|---|
  | `max-lines` | Plus de N lignes (N = 200 par défaut) | avertissement |
  | `dead-import` | Un import `@chemin` qui ne résout vers aucun fichier | erreur |
  | `dead-link` | Un lien Markdown vers un `.md` inexistant | avertissement |
  | `secret` | Un préfixe de clé connu, avec la valeur masquée | erreur |

- **Déterminisme** : les mêmes fichiers donnent une sortie identique octet pour octet. L'OS cible est Windows, mais la sortie est conçue pour rester identique ailleurs.
- **Codes de retour** : `0` = aucun constat n'atteint le seuil `--fail-on`, `1` = au moins un l'atteint, `2` = erreur d'usage ou interne. Le seuil vaut `error` par défaut : les avertissements ne font échouer la commande qu'avec `--fail-on warn`. Avec `--format json`, l'outil sert de gate de CI dès la v1.
- **Diffusion** : privée, via GitHub Packages (registre npm `https://npm.pkg.github.com`).

**Non-objectifs v1**
- **Autres fichiers** : `settings.json`, `settings.local.json`, `.mcp.json`, agents, commandes, skills, `.claude/rules/`, `CLAUDE.local.md`, `AGENTS.md`.
- **Autres règles** : clé inconnue, JSON invalide, permissions, hooks réseau, chemins entre backticks, secrets détectés par entropie.
- **Hors périmètre d'analyse** : chemins absolus, en `~/` ou au-dessus de la racine ; contenu des fichiers importés (seule leur existence est vérifiée).
- **Pas de configuration ni d'extension** : ni fichier de config, ni commentaires de suppression, ni auto-fix (lecture seule), ni règles personnalisées.
- **Pas d'autres surfaces** : SARIF, couleurs, action CI, hook pre-commit, extension d'éditeur, exécutable autonome.
- **Pas d'autres environnements** : ni réseau, ni LLM, ni sandbox (dépôts de confiance), ni npm public, ni support garanti de Linux et macOS.

## 3. Design

### 3.0 Parcours

Seuls le code source, la CI du dépôt et le registre sont en ligne, tous sur GitHub ; l'analyse tourne toujours sur le poste de l'utilisateur, sans réseau.
- **Créateur** : développe et lance `pnpm verify` en local ; pousse sur GitHub, où la CI relance `pnpm verify` sous Windows ; produit les deux `.tgz` avec `pnpm -r pack` ; les fait tester (installation sans token) ; enfin publie `core` puis le CLI sur GitHub Packages et donne accès aux deux paquets.
- **Utilisateur** : s'il installe depuis GitHub Packages, crée une fois un token `read:packages` et un `.npmrc` pour `@oumardiagne` ; installe les deux `.tgz` ou `@oumardiagne/claudoscope` ; lance `npx claudoscope` à la racine de son projet ; lit le code de retour, corrige et relance jusqu'à `0` ; peut ajouter la même commande à sa CI avec `--format json`.

### 3.1 Surface produit

**Commande** : `claudoscope [chemin]`, avec le dossier courant par défaut, car l'usage visé est « je lance l'outil dans mon dépôt ».

**Options** : `--max-lines <n>` (200), `--format text|json` (`text`), `--fail-on error|warn` (`error`), `--help`, `--version`. C'est la seule configuration de la v1.

**Sorties** : en texte brut sans couleur, une ligne par constat (`chemin:ligne:colonne  gravité  règle  message`) puis un bilan `N erreur(s), M avertissement(s)` ; en JSON, le tableau `Finding[]` trié, avec un ordre des clés et une indentation fixes.

**Lecture des fichiers** :
- **Chemins** *(doc)* : un chemin relatif se résout par rapport au fichier qui le contient ; le code inline et les blocs de code sont ignorés ; les espaces s'échappent avec `\` ; un chemin entre guillemets n'est pas un import.
- **Imports** : un `@` n'est un import qu'en début de texte ou après une espace, pour qu'une adresse e-mail n'en soit jamais un. mdast délimite les zones de texte, mais chemin et colonne sont lus dans le source brut (`start.offset` à `end.offset`), car la `value` d'un nœud est déjà transformée.
- **Liens `.md`** : l'ancre `#…` est retirée, et elle n'est pas vérifiée.
- **Portée** : `dead-import` et `dead-link` ignorent le code et les commentaires HTML, que Claude Code retire avant l'injection *(doc)* ; `secret` et `max-lines` lisent tout le fichier, car un secret commité reste exposé où qu'il soit.
- **Normalisation** : UTF-8 sans BOM, CRLF ramené à LF, et un saut de ligne final ne compte pas comme une ligne.
- **Casse** : l'existence d'un fichier est vérifiée en respectant la casse sur tous les OS, pour que `@Docs/a.md` soit signalé partout quand le fichier s'appelle `docs/a.md`.

**Secrets** : liste fermée de motifs (AWS, GitHub, GitLab, npm, Anthropic, Slack, clés privées), chacun défini par un préfixe, un jeu de caractères et une longueur pour limiter les faux positifs. Le préfixe générique `sk-` est exclu. Un constat n'affiche que le préfixe suivi de `****`, et ajouter un motif demande du code et une fixture.

### 3.2 Stack

| Choix | Justification |
|---|---|
| TypeScript, Node ≥ 24, ESM seul | Contrainte posée ; Node 22 sort de maintenance le 30/04/2027, Node 24 est maintenu jusqu'au 30/04/2028. |
| pnpm et ses workspaces, version figée dans `packageManager` | Son `node_modules` strict renforce la frontière core/cli, et `workspace:*` relie les paquets sans outil de monorepo. |
| Licence MIT | Choix posé ; attention, MIT autorise tout destinataire à redistribuer le paquet. |
| `tsc -b` avec des références de projet | Le compilateur gère seul l'ordre core → cli, sans bundler. |
| `mdast-util-from-markdown` dans `core` | Conforme à CommonMark, avec les positions : le code est exclu sans heuristique. |
| `parseArgs` de `node:util` dans `cli` | Aucune dépendance pour cinq options. |
| Vitest, seuil de 90 % des lignes sur `core` | Snapshots et couverture pour une seule dépendance de développement. |
| Biome | Un seul outil pour le lint et le formatage. |
| GitHub Actions sous `windows-latest`, Node 24 | Lance `pnpm verify` sur l'OS cible et la version minimale ; ce n'est pas une surface produit. |

### 3.3 Architecture en frontières

```
packages/cli  ──dépend de──▶  packages/core  ──dépend de──▶  mdast
(lecture disque, arguments,       (fonctions pures : sélection des fichiers,
 rendu texte/JSON, code retour)    parsing, règles, tri, masquage des secrets)
```

**`@oumardiagne/claudoscope-core`**
- **Contrat** : entrée `{ files: {path, content}[], exists(path): boolean }`, chemins relatifs à la racine avec des `/` ; sortie `Finding[]` (`ruleId`, `severity`, `path`, `line`, `column`, `message`) triée par chemin, ligne, colonne puis règle. Il exporte aussi `isTargetFile(path)`, car savoir quoi analyser est une connaissance métier.
- **Modèle de règle** : `{ id, severity, docs, check(ctx) => Finding[] }`, avec un `id` stable, `severity` à `error` ou `warn` (les valeurs que compare `--fail-on`), une phrase de `docs` et un `check` pur. Les règles vivent dans `rules/`, à côté d'un module de parsing et d'un module de chemins ; `lint()` les orchestre.
- **Chemins** : sans `node:path`, `core` réimplémente en POSIX pur la résolution, la normalisation de `.` et `..`, et la détection des chemins hors dépôt (absolus, `~/`, lettre de lecteur, remontée), qui ne sont jamais transmis à `exists`.
- **Tri** : comparaison par unités de code (`a < b`), jamais `localeCompare`, qui dépend de la locale et de la version d'ICU.

**`@oumardiagne/claudoscope`** (le CLI, avec le binaire `claudoscope`)
- **Rôle** : analyse les arguments, parcourt le dépôt (sans suivre les liens symboliques, sans `.git` ni `node_modules`, sans lire le `.gitignore`), lit les fichiers et fournit `exists` en comparant le nom exact des entrées de dossier. Il appelle `core`, affiche le texte ou le JSON et fixe le code de retour.
- **Erreurs** : un chemin illisible ou un argument invalide donne le code 2.

**Distribution sur GitHub Packages** *(doc GitHub)*
- **Scope et dépôt** : le scope est le login GitHub personnel en minuscules, `oumardiagne`, pour le dépôt `https://github.com/OumarDiagne/dd-claudoscope` ; le champ `repository` de chaque paquet doit correspondre à cette URL.
- **Ordre et versions** : `core` est publié avant le CLI, car `workspace:*` devient une version exacte au `pack` ; les deux paquets partagent toujours la même version, et un test le vérifie.
- **Accès** : installer comme publier exige un token, un PAT classique (`read:packages`) sur les postes et le `GITHUB_TOKEN` en CI. Un `.npmrc` associe le scope au registre, sans jamais contenir le token. Chaque utilisateur doit recevoir l'accès aux deux paquets.

### 3.4 Première tranche verticale

**Contenu** : la règle `dead-import` de bout en bout (découverte des trois emplacements, lecture, parsing mdast sans le code, résolution et `exists`, rendu texte et JSON, codes 0, 1 et 2), car c'est la seule qui traverse toutes les frontières et produit un code 1.

**Livrable** : les deux tarballs issus de `pnpm -r pack`, installés ensemble (`npm install ./core.tgz ./cli.tgz`), sans publication. Le CLI seul ne suffit pas : il chercherait `core` sur un registre.

**Fixtures** : les dépôts de test sont écrits dans un dossier temporaire pendant le test, et les faux secrets sont assemblés par concaténation. Aucun `CLAUDE.md` fautif ni motif de secret littéral ne vit dans le dépôt, ce qui rend le dogfooding possible.

## 4. Alternatives écartées

| Alternative | Trade-off qui motive le rejet |
|---|---|
| Un seul paquet avec une frontière interne | Moins coûteux, mais la frontière ne repose que sur la convention, et chaque surface obligerait à extraire `core`. |
| Publication sur le npm public | Pas d'authentification, mais la diffusion visée est interne ; le privé coûte une configuration du registre par poste. |
| Compte d'organisation GitHub | Simplifierait l'accès d'une équipe, inutile en v1 ; à reconsidérer lors d'une diffusion en entreprise. |
| Scope tiré du nom de la machine | GitHub Packages rattache le scope à un compte GitHub, et un nom de machine n'est ni stable ni partagé. |
| Exécutable autonome | Évite d'installer Node, mais impose une compilation par OS, une signature et de gros artefacts. |
| Action CI ou hook pre-commit en v1 | Une surface de plus avant que le contrat de sortie soit stable. |
| npm workspaces | Aucun outil à installer, mais une dépendance non déclarée par `core` passerait inaperçue. |
| Casse de l'OS local pour `exists` | Fidèle à la machine, mais Windows et Linux donneraient des résultats différents. |
| Turborepo, Nx, Changesets | Gain nul pour deux paquets en version commune. |
| Bundler (tsup, esbuild) | Artefact plus compact, mais un outil de plus sans bénéfice pour un CLI publié sur un registre. |
| Regex maison ou markdown-it | La regex rate le code ; markdown-it ne donne pas de colonnes au niveau inline. |
| commander ou yargs | Une dépendance pour cinq options et une seule commande. |
| `node:test` | Aucune dépendance, mais snapshots, couverture et mode watch moins pratiques. |
| ESLint + Prettier | Deux outils et deux configurations au lieu d'un. |
| Longueur comptée en tokens | Exige un tokenizer qui dépend du modèle ; la doc raisonne en lignes. |
| Secrets détectés par entropie | Plus de détections, mais trop de faux positifs pour un audit. |
| Lecture du `.gitignore` ou `git ls-files` | Un parseur de plus, ou exécuter git ; les exclusions codées en dur suffisent. |

## 5. Invariants d'architecture (pour le futur CLAUDE.md)

1. `core` n'importe aucun module `node:*` et ne fait aucune entrée-sortie ; toutes les entrées-sorties vivent dans `cli`.
2. La dépendance va dans un seul sens : `cli` → `core`, jamais l'inverse.
3. Les mêmes fichiers donnent la même sortie octet pour octet sur tout OS : tri par unités de code (jamais selon la locale), chemins relatifs avec des `/`, existence vérifiée en respectant la casse.
4. Aucun accès réseau, et aucune exécution de code ou de commande provenant du dépôt analysé.
5. Lecture seule : l'outil ne crée, ne modifie ni ne supprime aucun fichier du dépôt analysé.
6. Un secret n'apparaît jamais en clair dans un constat ; le masquage se fait dans `core`.
7. Chaque règle a un `id` stable, une gravité, une documentation d'une ligne, un `check` pur, une fixture saine et une fautive ; ajouter une règle n'en modifie aucune autre.
8. Le code de retour vaut 1 si et seulement si un constat atteint le seuil `--fail-on` ; toute exception interne est rattrapée et donne 2, jamais le 1 d'un plantage de Node.
9. Les formats texte et JSON sont des contrats protégés par snapshot : toute modification doit être volontaire.
10. Un chemin hors du dépôt n'est jamais vérifié.

## 6. Gates de validation

| Phase | Preuve observable |
|---|---|
| 0. Squelette | `pnpm verify` (lint, types, tests, couverture) passe en local et en CI sous Windows ; un `import "node:fs"` dans `core` le fait échouer. |
| 1. Tranche `dead-import` | Sur la fixture « import mort », les sorties texte et JSON correspondent aux snapshots et le code vaut 1 ; sur la fixture saine, 0. Ni un import entre backticks, ni une adresse e-mail, ni un import en commentaire HTML ne sont signalés. `--inconnu` donne 2. |
| 2. `max-lines` et `dead-link` | 201 lignes donnent un avertissement et le code 0, ou 1 avec `--fail-on warn` ; 200 lignes, aucun constat. Un lien `x.md#ancre` mort est signalé. |
| 3. `secret` | Chaque motif est détecté, y compris dans un bloc de code ou un commentaire HTML, et le code vaut 1 ; la valeur brute n'apparaît jamais dans la sortie. |
| 4. Déterminisme | Sous Windows, deux exécutions donnent une sortie identique, avec des chemins en `/` ; une fixture CRLF donne la même sortie que sa version LF ; `@Docs/a.md` est signalé pour un fichier `docs/a.md`. La couverture de `core` atteint 90 %. |
| 5. Dogfooding | À la racine du dépôt, `claudoscope --fail-on warn` sort avec le code 0, et le dépôt est identique avant et après. |
| 6. Distribution | Dans un dossier vierge sans réseau, les deux tarballs installés puis `npx claudoscope` reproduisent les snapshots. Après la publication (action humaine), `pnpm add @oumardiagne/claudoscope` avec un token `read:packages` fait de même. |

## 7. Questions ouvertes

Aucune. Toutes les questions ont été tranchées pendant la session de design.

## 8. Verdict final

**Prêt pour création du dépôt : oui.** Le périmètre, la stack, l'architecture, les gates et la distribution sont tranchés.
