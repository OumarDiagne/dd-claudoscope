# Claudoscope : design doc

*Version finale du 19/12/2026, amendée le 20/12/2026 (livrable en deux tarballs, accès aux deux paquets, précisions de déterminisme)*

## 1. Contexte

Claude Code charge automatiquement les fichiers `CLAUDE.md` versionnés dans un dépôt et les injecte dans le contexte du modèle à chaque session. Ces fichiers se dégradent sans que rien ne le signale :
- des imports `@…` ou des liens pointent vers des fichiers qui n'existent plus ;
- le fichier dépasse une longueur raisonnable (la doc officielle recommande moins de 200 lignes, car au-delà l'adhérence baisse) ;
- un secret est commité dans le fichier.

Claudoscope est un linter déterministe, local et hors ligne. Il détecte ces problèmes dans des dépôts connus, internes à une entreprise ou appartenant à des organisations reconnues.

## 2. Objectifs / Non-objectifs

**Objectifs v1**
- **Fichiers analysés** : `./CLAUDE.md`, `./.claude/CLAUDE.md` et les `CLAUDE.md` des sous-dossiers. Ce sont les emplacements de projet définis par la doc officielle.
- **Quatre règles** :

  | Identifiant | Ce qu'elle signale | Gravité |
  |---|---|---|
  | `max-lines` | Plus de N lignes (N = 200 par défaut) | avertissement |
  | `dead-import` | Un import `@chemin` qui ne résout vers aucun fichier | erreur |
  | `dead-link` | Un lien Markdown vers un `.md` inexistant | avertissement |
  | `secret` | Un préfixe de clé connu, avec la valeur masquée | erreur |

- **OS cible** : Windows.
- **Déterminisme** : les mêmes fichiers donnent une sortie identique octet pour octet ; elle est conçue pour le rester sur d'autres OS, afin qu'en ajouter un ne change pas le contrat.
- **Codes de retour** : `0` = aucun constat n'atteint le seuil `--fail-on`, `1` = au moins un constat l'atteint, `2` = erreur d'usage ou erreur interne. Le seuil vaut `error` par défaut, donc les avertissements ne font pas échouer la commande sauf avec `--fail-on warn`.
- **Utilisable en CI dès la v1** : grâce à `--format json` et `--fail-on`, sans surface dédiée.
- **Diffusion** : privée, via GitHub Packages (registre npm `https://npm.pkg.github.com`).

**Non-objectifs v1**
- **Autres fichiers** : `settings.json`, `settings.local.json`, `.mcp.json`, agents, commandes, skills, `.claude/rules/`, `CLAUDE.local.md`, `AGENTS.md`.
- **Autres règles** : clé inconnue, JSON invalide, permissions, hooks réseau, chemins entre backticks, détection de secrets par entropie.
- **Chemins hors dépôt** : chemins absolus, chemins en `~/`, chemins qui remontent au-dessus de la racine.
- **Contenu des fichiers importés** : la v1 vérifie seulement qu'ils existent, sans les analyser à leur tour.
- **Configuration** : ni fichier de configuration ni commentaires de suppression.
- **Auto-correction** : pas d'auto-fix ; l'outil reste en lecture seule.
- **Autres sorties et surfaces** : sortie SARIF, couleurs, action CI, hook pre-commit, extension d'éditeur, exécutable autonome.
- **Extensibilité** : pas de règles personnalisées ni de plugins.
- **Accès externes** : ni réseau ni LLM.
- **Dépôts non fiables** : pas de sandbox.
- **Publication publique** : rien n'est publié sur le registre npm public.
- **Autres OS** : Linux et macOS ne sont ni testés ni garantis en v1.

## 3. Design

### 3.0 Parcours : qui fait quoi, où

Deux acteurs : le **créateur** (mainteneur de Claudoscope) et l'**utilisateur** (une personne qui vérifie son propre projet). Seuls trois éléments sont en ligne, tous sur GitHub : le code source, la CI du dépôt et le registre GitHub Packages. L'analyse elle-même tourne toujours sur le poste de l'utilisateur, sans réseau.

**Côté créateur**

| Étape | Action | Où | Résultat attendu |
|---|---|---|---|
| C1. Développer | Écrire le code et les tests, lancer `pnpm verify` | Poste local | Lint, types et tests au vert |
| C2. Partager le code | `git push` vers le dépôt | En ligne (GitHub) | La CI relance `pnpm verify` sous Windows et passe |
| C3. Fabriquer l'outil | `pnpm -r pack` | Poste local | Deux fichiers `.tgz` (core et CLI) |
| C4a. Faire tester (avant publication) | Envoyer les deux `.tgz` à un testeur | Hors registre (fichiers transmis) | Le testeur peut installer sans token |
| C4b. Diffuser (après validation) | Publier core puis le CLI sur GitHub Packages, donner à l'utilisateur l'accès aux deux paquets | En ligne (GitHub Packages) | Les paquets sont installables par les personnes autorisées |

**Côté utilisateur**

| Étape | Action | Où | Résultat attendu |
|---|---|---|---|
| U1. Préparer l'accès (une fois, cas C4b seulement) | Créer un token `read:packages`, ajouter le `.npmrc` qui associe `@oumardiagne` au registre | Poste local + GitHub | npm sait où trouver les paquets |
| U2. Installer | `npm install` des deux `.tgz` (cas C4a) ou de `@oumardiagne/claudoscope` (cas C4b) | Local, ou téléchargement depuis GitHub Packages | La commande `claudoscope` est disponible |
| U3. Analyser | `npx claudoscope` à la racine de son projet | Poste local, hors ligne, lecture seule | Une ligne par problème, puis un bilan |
| U4. Lire le verdict | Code de retour | — | `0` rien de bloquant, `1` au moins un problème au seuil, `2` mauvaise commande ou erreur interne |
| U5. Corriger et relancer | Modifier ses `CLAUDE.md`, relancer U3 | Poste local | Code `0` |
| U6. Automatiser (facultatif) | Même commande dans sa propre CI, avec `--format json` | En ligne (sa CI) | Sa CI échoue si un problème réapparaît |

Le détail de chaque étape est donné dans la suite : surface produit (§3.1) pour U3 à U6, architecture (§3.3) pour C1 et C2, distribution (§3.3) et tranche verticale (§3.4) pour C3, C4 et U1, U2.

### 3.1 Surface produit

**Commande** : `claudoscope [chemin]`. Le chemin vaut le dossier courant par défaut, parce que l'usage visé est « je lance l'outil dans mon dépôt ».

**Options** : `--max-lines <n>` (200 par défaut), `--format text|json` (`text` par défaut), `--fail-on error|warn` (`error` par défaut), `--help`, `--version`. C'est la seule configuration de la v1, et elle reste visible dans la commande elle-même.

**Sortie texte** : du texte brut, sans couleur, pour qu'elle soit déterministe et facile à tester. Une ligne par constat, au format `chemin:ligne:colonne  gravité  règle  message`, puis une ligne de bilan `N erreur(s), M avertissement(s)`.

**Sortie JSON** : le tableau `Finding[]` trié, avec un ordre des clés et une indentation fixes, pour qu'une CI puisse le lire et qu'il reste stable en snapshot.

**Résolution des chemins** *(doc)* : un chemin relatif se résout par rapport au fichier qui le contient. Ce qui est dans du code inline ou un bloc de code est ignoré. Les espaces s'échappent avec `\`. Un chemin entre guillemets n'est pas un import.

**Reconnaissance d'un import** : un `@` n'est reconnu comme import qu'en début de texte ou après une espace, pour qu'une adresse e-mail ne soit jamais prise pour un import.

**Extraction depuis le source brut** : mdast sert à délimiter les zones de texte (hors code et hors commentaires HTML), mais le chemin et la colonne d'un import sont lus dans le source brut, entre les positions `start.offset` et `end.offset` du nœud. La valeur `value` d'un nœud texte est déjà transformée (échappements `\_`, références `&amp;`, emphase qui découpe le nœud) et fausserait le chemin comme la colonne.

**Liens `.md`** : on retire l'ancre `#…` avant de vérifier le fichier, et on ne vérifie pas l'ancre elle-même.

**Normalisation** : fichiers lus en UTF-8 sans BOM, fins de ligne CRLF ramenées à LF, et un saut de ligne final ne compte pas comme une ligne supplémentaire.

**Sensibilité à la casse** : l'existence d'un fichier est vérifiée en respectant la casse sur tous les OS, pour que `@Docs/a.md` soit signalé partout quand le fichier s'appelle `docs/a.md`, comme sous Linux.

**Portée des règles** : `dead-import` et `dead-link` ne lisent que le texte Markdown, hors code et hors commentaires HTML, car Claude Code retire ces commentaires avant l'injection *(doc)* et un import qu'ils contiennent n'atteint donc jamais le modèle. `secret` et `max-lines` lisent le fichier brut, code et commentaires compris, car un secret commité reste exposé où qu'il soit.

**Motifs de secrets** : la liste est fermée ; chaque motif associe un préfixe à un jeu de caractères et une longueur, pour limiter les faux positifs. Un constat n'affiche que le préfixe suivi de `****`.

| Fournisseur | Motif détecté |
|---|---|
| AWS | `AKIA` ou `ASIA` suivi de 16 caractères `[A-Z0-9]` |
| GitHub | `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_` suivi de 36 caractères `[A-Za-z0-9]` ; `github_pat_` suivi d'au moins 20 caractères `[A-Za-z0-9_]` |
| GitLab | `glpat-` suivi d'au moins 20 caractères `[A-Za-z0-9_-]` |
| npm | `npm_` suivi de 36 caractères `[A-Za-z0-9]` |
| Anthropic | `sk-ant-` suivi d'au moins 20 caractères `[A-Za-z0-9_-]` |
| Slack | `xoxb-`, `xoxp-`, `xoxa-`, `xoxr-`, `xoxs-` suivi d'au moins 10 caractères `[A-Za-z0-9-]` |
| Clé privée | une ligne `-----BEGIN … PRIVATE KEY-----` |

Le préfixe générique `sk-` est exclu, car il est trop bruyant. Ajouter un motif est une modification de code accompagnée de sa fixture.

### 3.2 Stack

| Choix | Justification |
|---|---|
| TypeScript, Node ≥ 24, ESM seul | C'est la contrainte posée ; Node 22 sort de maintenance le 30/04/2027 alors que Node 24 est maintenu jusqu'au 30/04/2028 (calendrier officiel vérifié le 19/12/2026). |
| pnpm et ses workspaces (`packages/core`, `packages/cli`), version figée dans le champ `packageManager` | C'est le choix posé ; son `node_modules` strict empêche un paquet d'utiliser une dépendance qu'il ne déclare pas, ce qui renforce la frontière core/cli, et `workspace:*` relie les deux paquets sans outil de monorepo. |
| Licence MIT | C'est le choix posé ; attention, MIT autorise tout destinataire du paquet à le redistribuer, ce qui va au-delà d'une diffusion strictement interne. |
| `tsc -b` avec des références de projet | Le compilateur gère seul l'ordre core → cli, sans bundler. |
| `mdast-util-from-markdown` dans `core` | Il est conforme à CommonMark et donne les positions ; en ne parcourant que les nœuds texte, on exclut le code sans heuristique. |
| `node:util` `parseArgs` dans `cli` | Aucune dépendance pour cinq options. |
| vitest, avec un seuil de 90 % des lignes sur `core` | Snapshots de sortie et seuil de couverture pour une seule dépendance de développement. |
| Biome | Un seul outil pour le lint et le formatage. |
| GitHub Actions sous `windows-latest`, Node 24, pour le dépôt lui-même | Exécute `pnpm verify` sur l'OS cible et la version minimale de Node ; ce n'est pas une surface produit (l'action CI distribuée reste un non-objectif). |

### 3.3 Architecture en frontières

```
packages/cli  ──dépend de──▶  packages/core  ──dépend de──▶  mdast
(lecture disque, arguments,       (fonctions pures : sélection des fichiers,
 rendu texte/JSON, code retour)    parsing, règles, tri, masquage des secrets)
```

**`@<compte-github>/claudoscope-core`**
- **Entrée** : `{ files: {path, content}[], exists(path): boolean }`. Les chemins sont relatifs à la racine, avec des `/`.
- **Sortie** : `Finding[]` (`ruleId`, `severity`, `path`, `line`, `column`, `message`), triée par chemin, puis ligne, puis colonne, puis règle.
- **Exporte aussi** `isTargetFile(path)` : savoir quels fichiers analyser est une connaissance métier, elle reste donc dans `core`.
- **Organisation interne** : un module de parsing, un module de chemins, puis les règles dans `rules/`, puis une fonction `lint()` qui les orchestre.
- **Module de chemins** : `core` n'ayant pas accès à `node:path`, il réimplémente en POSIX pur la résolution relative, la normalisation de `.` et `..`, et la détection des chemins hors dépôt (absolus, `~/`, lettre de lecteur, remontée au-dessus de la racine). Un chemin hors dépôt n'est jamais transmis à `exists`.
- **Tri** : les chaînes sont comparées par unités de code (`a < b`), jamais avec `localeCompare`, dont le résultat dépend de la locale et de la version d'ICU de la machine.
- **Modèle de règle** : `{ id, severity, docs, check(ctx) => Finding[] }`. `id` est stable et sert de clé dans la sortie (`dead-import`, par exemple), `severity` vaut `error` ou `warn` (les valeurs que compare `--fail-on`), `docs` est une phrase de documentation, et `check` est une fonction pure qui reçoit le fichier analysé et `exists`.

**`@<compte-github>/claudoscope`** (le CLI, avec le binaire `claudoscope`)
- **Rôle** : analyse les arguments, parcourt le dépôt, lit les fichiers et fournit `exists` en comparant le nom exact des entrées de dossier sur le disque. Il appelle ensuite `core`, affiche le texte ou le JSON et fixe le code de retour selon `--fail-on`.
- **Parcours du dépôt** : pas de suivi des liens symboliques, `.git` et `node_modules` exclus, pas de lecture du `.gitignore`.
- **Erreurs** : un chemin illisible ou un argument invalide donne le code 2.

**Distribution sur GitHub Packages** *(doc GitHub)*
- **Scope** : `<compte-github>` est le login du compte GitHub personnel propriétaire du dépôt, écrit en minuscules ; GitHub Packages n'accepte que des paquets scopés. Valeur retenue : `oumardiagne`, pour le dépôt `https://github.com/OumarDiagne/dd-claudoscope` ; les paquets s'appellent donc `@oumardiagne/claudoscope-core` et `@oumardiagne/claudoscope`.
- **Accès** : avec un compte personnel, chaque personne qui installe l'outil doit recevoir un accès aux **deux** paquets (`claudoscope-core` et `claudoscope`) et créer son propre token.
- **Ordre et versions** : `core` est publié avant le CLI, car le `workspace:*` du CLI est réécrit en version exacte au moment du `pack`. Les deux paquets partagent toujours la même version, et un test le vérifie.
- **Dépôt** : le code est hébergé sur GitHub, car le champ `repository` de chaque paquet doit correspondre à l'URL du dépôt.
- **Authentification** : installer comme publier exige un token, y compris pour lire. Sur les postes, c'est un personal access token *classique* (scope `read:packages` pour installer) ; dans GitHub Actions, c'est le `GITHUB_TOKEN`.
- **Configuration** : un `.npmrc` associe le scope au registre (`@<compte-github>:registry=https://npm.pkg.github.com`) ; pnpm lit ce même fichier. Le token n'est jamais commité.

### 3.4 Première tranche verticale

**Contenu de la tranche** : la règle `dead-import` de bout en bout.
- découverte des trois emplacements de `CLAUDE.md` ;
- lecture des fichiers ;
- parsing mdast, avec exclusion du code ;
- résolution relative des chemins et appel à `exists` ;
- rendu texte et JSON, codes de retour 0, 1 et 2.

**Pourquoi celle-là** : c'est la seule règle qui traverse toutes les frontières et qui produit un code 1.

**Livrable** : les deux tarballs issus de `pnpm -r pack` (`core` et CLI), installés ensemble en une seule commande (`npm install ./core.tgz ./cli.tgz`), sans publication. Le tarball du CLI seul ne suffit pas : sa dépendance vers `core` serait cherchée sur un registre, où elle n'existe pas encore.

**Fixtures** : les dépôts de test de bout en bout sont écrits dans un dossier temporaire pendant le test, et les faux secrets sont assemblés par concaténation. Ainsi, aucun `CLAUDE.md` fautif ni motif de secret littéral ne vit dans le dépôt, ce qui rend le dogfooding possible et évite d'alerter un scanner de secrets.

## 4. Alternatives écartées

| Alternative | Trade-off qui motive le rejet |
|---|---|
| Un seul paquet avec une frontière interne | Il est moins coûteux, mais la frontière ne repose alors que sur la convention et chaque nouvelle surface oblige à extraire `core` ; le choix est de payer le monorepo dès maintenant. |
| Publication sur le npm public | Elle supprime l'authentification au registre, mais la diffusion visée est interne ; le privé évite aussi la question de la disponibilité des noms, au prix d'une configuration du registre sur chaque poste et en CI. |
| Compte d'organisation GitHub | Il simplifierait l'accès d'une équipe, mais il n'est pas nécessaire pour la v1 ; à reconsidérer quand l'outil sera diffusé dans l'entreprise. |
| Scope tiré du nom de la machine | Il est immédiat, mais GitHub Packages rattache le scope à un compte GitHub, et un nom de machine n'est ni stable ni partagé par l'équipe. |
| Exécutable autonome | Il évite d'installer Node, mais impose une compilation par OS, une signature et de gros artefacts. |
| Action CI ou hook pre-commit en v1 | Ce serait une surface de plus avant que le contrat de sortie soit stable. |
| npm workspaces | Aucun outil à installer, mais son `node_modules` n'est pas strict : une dépendance non déclarée par `core` passerait inaperçue. |
| Vérifier l'existence selon la casse de l'OS local | Ce serait fidèle à la machine, mais Windows et macOS donneraient un résultat différent de Linux, contrairement au déterminisme visé. |
| Turborepo, Nx, Changesets | Leur gain d'outillage est nul pour deux paquets en version commune. |
| Bundler (tsup, esbuild) | Il produirait un artefact plus compact, mais ajoute un outil sans bénéfice pour un CLI publié sur un registre npm. |
| Regex maison ou markdown-it | La regex rate le code inline et les blocs de code ; markdown-it ne donne pas de colonnes au niveau inline. |
| commander ou yargs | Une dépendance pour cinq options et une seule commande. |
| `node:test` | Aucune dépendance, mais l'outillage de snapshots, de couverture et le mode watch sont moins pratiques. |
| ESLint + Prettier | Deux outils et deux configurations au lieu d'un. |
| Longueur comptée en tokens | Il faudrait un tokenizer, qui dépend du modèle ; la doc raisonne d'ailleurs en lignes. |
| Détection de secrets par entropie | Elle détecte plus de secrets, mais produit trop de faux positifs pour un audit. |
| Lecture du `.gitignore` ou `git ls-files` | Il faudrait un parseur supplémentaire, ou exécuter git ; les exclusions codées en dur suffisent en v1. |

## 5. Invariants d'architecture (pour le futur CLAUDE.md)

1. `core` n'importe aucun module `node:*` et ne fait aucune entrée-sortie ; toutes les entrées-sorties vivent dans `cli`.
2. La dépendance va dans un seul sens : `cli` → `core`, jamais l'inverse.
3. Les mêmes fichiers donnent la même sortie octet pour octet sur tout OS : constats triés par comparaison d'unités de code (jamais selon la locale), chemins relatifs avec des `/`, existence des fichiers vérifiée en respectant la casse.
4. Aucun accès réseau, et aucune exécution de code ou de commande provenant du dépôt analysé.
5. L'outil est en lecture seule : il ne crée, ne modifie ni ne supprime aucun fichier du dépôt analysé.
6. Un secret n'apparaît jamais en clair dans un constat ; le masquage se fait dans `core`, pour que chaque surface en hérite.
7. Chaque règle a un `id` stable, une gravité, une documentation d'une ligne, une fonction `check` pure, une fixture saine et une fixture fautive ; ajouter une règle ne modifie aucune autre règle.
8. Le code de retour vaut 1 si et seulement si au moins un constat atteint le seuil `--fail-on` (`error` par défaut) ; par défaut, les avertissements ne changent pas le code de retour. Toute exception interne est rattrapée et donne le code 2, jamais le 1 qu'un plantage non rattrapé de Node produirait.
9. Les formats texte et JSON sont des contrats protégés par snapshot : toute modification doit être volontaire.
10. Un chemin hors du dépôt n'est jamais vérifié.

## 6. Gates de validation

| Phase | Preuve observable |
|---|---|
| 0. Squelette | `pnpm verify` (lint, types, tests et couverture) passe, en local et en CI sous Windows. Ajouter `import "node:fs"` dans `core` fait échouer la vérification automatique. |
| 1. Tranche `dead-import` | Sur la fixture « import mort », les sorties texte et JSON correspondent à leurs snapshots et le code vaut 1. Sur la fixture saine, le code vaut 0. Un import entre backticks n'est pas signalé, ni une adresse e-mail, ni un import placé dans un commentaire HTML. `--inconnu` donne le code 2. |
| 2. `max-lines` et `dead-link` | Un fichier de 201 lignes donne un avertissement et le code 0, ou le code 1 avec `--fail-on warn` ; à 200 lignes, aucun constat. Un lien `x.md#ancre` mort est signalé. |
| 3. `secret` | Chaque motif de la liste est détecté, y compris dans un bloc de code ou un commentaire HTML, et le code vaut 1. Une recherche de la valeur brute dans la sortie ne renvoie rien. |
| 4. Déterminisme | Sous Windows, deux exécutions sur les mêmes fixtures donnent une sortie identique octet pour octet, avec des chemins affichés en `/`. Une fixture en fins de ligne CRLF donne la même sortie que sa version LF. `@Docs/a.md` est signalé quand le fichier s'appelle `docs/a.md`, alors même que le système de fichiers de Windows ne distingue pas la casse. La couverture de `core` est d'au moins 90 %. |
| 5. Dogfooding | Lancé à la racine du dépôt Claudoscope, qui a son propre `CLAUDE.md`, `claudoscope --fail-on warn` sort avec le code 0, et le dépôt est identique avant et après l'exécution. |
| 6. Distribution | Dans un dossier vierge, sans réseau, `npm install` des deux tarballs issus de `pnpm -r pack` puis `npx claudoscope` reproduit les snapshots. La publication sur GitHub Packages reste une action humaine ; ensuite, `pnpm add @<compte-github>/claudoscope` dans un dossier vierge, avec un token `read:packages`, installe un binaire qui reproduit les snapshots. |

## 7. Questions ouvertes

Aucune. Toutes les questions ont été tranchées pendant la session de design.

## 8. Verdict final

**Prêt pour création du dépôt : oui.** Aucune question ne reste ouverte : le périmètre, la stack, l'architecture, les gates et la distribution sont tranchés.
