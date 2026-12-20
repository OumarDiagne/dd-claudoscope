# Phases 4 et 5 : déterminisme, couverture et dogfooding

Ce fichier décrit le déroulé des phases 4 et 5 des gates du [design doc](design-doc.md) (§6). Il suit la même méthode que [tranche-verticale.md](tranche-verticale.md), [phase-2.md](phase-2.md) et [phase-3.md](phase-3.md). En cas de divergence, le design doc prime.

Les deux phases sont groupées parce qu'elles ne changent presque pas le code : ce sont des **preuves** à ajouter (tests et un pas de CI) sur un outil dont les quatre règles existent déjà.

## Objet et cible

**Gate 4 (déterminisme, §6)** :
- sous Windows, deux exécutions donnent une sortie identique, avec des chemins en `/` ;
- une fixture CRLF donne la même sortie que sa version LF ;
- `@Docs/a.md` est signalé pour un fichier `docs/a.md` ;
- la couverture de `core` atteint 90 %.

**Gate 5 (dogfooding, §6)** : à la racine du dépôt, `claudoscope --fail-on warn` sort avec le code 0, et le dépôt est identique avant et après.

## Invariants applicables

Ceux des phases précédentes (voir [.claude/rules/claudoscope-core.md](.claude/rules/claudoscope-core.md)), et en particulier :

- **Invariant 3** : même sortie octet pour octet sur tout OS (tri par unités de code, chemins en `/`, casse respectée).
- **Invariant 5** : lecture seule.
- **Invariant 9** : les snapshots existants ne changent pas.

## Où en est-on déjà

Une partie des preuves existe, mais au niveau des unités ou sans le lien complet avec le disque. Le plan ne refait que ce qui manque.

| Preuve du gate | Déjà en place | Manque |
|---|---|---|
| Deux exécutions identiques | `e2e.test.ts` : deux appels de `run` donnent la même sortie | Un dépôt créé dans un autre ordre doit donner la même sortie ; un vrai processus (`bin`) doit la donner aussi |
| Chemins en `/` | Le JSON de l'e2e liste `.claude/CLAUDE.md`, `sub/CLAUDE.md` | Vérifier aussi le rendu texte, et sur un processus réel |
| CRLF = LF | Tests unitaires de `core` (chaque règle) et `repo.test.ts` (le contenu brut est lu tel quel) | Une fixture CRLF **écrite sur le disque** et passée au CLI, comparée à sa version LF, pour les quatre règles |
| `@Docs/a.md` pour `docs/a.md` | Test unitaire de `core` ; e2e avec `@../Docs/a.md` depuis `.claude/` ; `repo.test.ts` sur la casse | Un test e2e nommé comme le gate, à la racine : `@Docs/a.md` signalé alors que `docs/a.md` existe |
| Couverture de `core` ≥ 90 % | Seuil configuré dans `vitest.config.ts` ; état actuel : 100 % des lignes, environ 94 % des branches | Rien à écrire : le gate se constate (`pnpm verify`) |
| `--fail-on warn` donne 0 à la racine | Lancé à la main avant chaque commit | Le rendre automatique (CI) |
| Dépôt identique avant et après | Rien | Un test de lecture seule, et un contrôle en CI |

## Décisions à valider

1. **Dogfooding en test ou en CI ?** Recommandation : **en CI seulement** (un pas après `pnpm verify`). Un test Vitest qui analyserait la racine du dépôt échouerait dès qu'on lance les tests hors du dépôt (copie, archive) et mêlerait les tests de l'outil à l'état de ses propres documents. Le test de lecture seule, lui, porte sur une fixture temporaire.
2. **« Identique avant et après »** : en test, on compare le contenu et la liste des fichiers d'une fixture avant et après `run`. En CI, `git status --porcelain` doit rester vide après l'analyse. Recommandation : faire les deux.
3. **Processus réel** : un test qui lance `node packages/cli/dist/bin.js` (compilé par `pnpm build`) prouve que la sortie est la même hors du helper `capture()` et que `process.exitCode` est bon. Il coûte un lancement de processus par cas ; recommandation : **un seul test** (texte et code de retour sur la fixture fautive), pas un par règle.
4. **README** : il date de la phase 0 (« aucune règle n'est implémentée »). Recommandation : le mettre à jour dans la phase 5, avec les options, les codes de retour et un lien vers [erreurs-et-codes.md](erreurs-et-codes.md).

## Méthode

Un commit par étape, `pnpm verify` vert à chaque fois, commits sur `main`. Fixtures écrites dans un dossier temporaire ; faux secrets assemblés par concaténation.

## Avancement

| Étape | Contenu | État |
|---|---|---|
| H1 | Déterminisme au niveau du CLI : CRLF sur disque, ordre de création, `@Docs/a.md`, processus réel | fait |
| H2 | Lecture seule, dogfooding en CI, README, mise à jour du suivi | fait |

H1 est terminée : `packages/cli/test/determinism.test.ts` ajoute 10 tests (349 au total) et le gate 4 passe. Aucun snapshot n'a changé, et la couverture de `core` reste à 100 % des lignes. Le test du binaire lance `tsc -b` avant de commencer (rapide quand `dist` est à jour), ce qui le rend autonome, y compris avec `pnpm test` seul sur un dépôt fraîchement cloné.

H2 est terminée : `packages/cli/test/readonly.test.ts` compare l'arborescence complète (noms, tailles, dates, empreintes) avant et après `run`, avec constats, sans constat et sur une erreur d'usage, et vérifie que la comparaison détecte bien une modification. `.github/workflows/ci.yml` lance `pnpm claudoscope --fail-on warn` après `pnpm verify`, puis échoue si `git status --porcelain` n'est pas vide. En local, la commande sort avec le code 0 et l'arbre de travail est identique avant et après. **En CI, le gate 5 reste à constater** après le premier envoi du dépôt. Le `README.md` est à jour. Les phases 4 et 5 sont terminées ; la prochaine étape est la phase 6 (distribution).

## H1. Déterminisme (gate 4)

- **CRLF sur disque** : une fixture qui contient les quatre règles (import mort, lien mort, secret, fichier long avec `--max-lines`), écrite une fois en LF et une fois en CRLF (avec et sans BOM). Les sorties texte et JSON doivent être identiques octet pour octet, positions comprises.
- **Ordre de création** : le même dépôt créé dans deux ordres différents (dossiers `a` puis `b`, puis l'inverse) donne la même sortie, ce qui prouve que le tri ne dépend pas de l'ordre du disque.
- **Casse** : test e2e `@Docs/a.md` dans `./CLAUDE.md` avec `docs/a.md` présent : un import mort, sur Windows comme ailleurs.
- **Chemins** : aucune barre oblique inverse dans les sorties texte et JSON, y compris pour un `CLAUDE.md` de sous-dossier.
- **Processus réel** : un test qui lance le binaire compilé sur la fixture fautive : même sortie que `run`, code 1 ; sur la fixture saine, code 0.
- **Couverture** : constater que `pnpm verify` reste vert avec le seuil de 90 % (aucune écriture prévue).

**Jalon** : `pnpm verify` vert, aucun snapshot existant modifié, gate 4 passé.

## H2. Dogfooding et lecture seule (gate 5)

- **Lecture seule** : sur une fixture temporaire, la liste des fichiers, leur contenu et leur date de modification sont identiques avant et après `run`, pour une analyse qui produit des constats et pour une qui n'en produit pas.
- **CI** : ajouter à `.github/workflows/ci.yml`, après `pnpm verify`, `pnpm claudoscope --fail-on warn` (le code 0 est exigé), puis un contrôle que `git status --porcelain` est vide.
- **Contrôle local** : lancer les mêmes deux commandes et constater le code 0 et un arbre propre.
- **Documentation** : `README.md` mis à jour, état du projet dans `CLAUDE.md` (phases 4 et 5 terminées, prochaine étape : phase 6), glossaire si un terme nouveau apparaît, ce fichier.

**Jalon** : gate 5 passé en local ; en CI, le résultat se constate après le premier envoi (le dépôt distant n'a jamais été consulté depuis cette session).

## Hors périmètre

- La distribution et la publication (phase 6) : démonstration « sans réseau », montée de version, publication humaine.
- Tout changement de format de sortie ou d'identifiants de règles.
- Un test automatique du dépôt réel dans Vitest (voir décision 1).

## Points ouverts à surveiller

- **Un seul OS testé** : le gate parle de Windows, et la CI tourne sous Windows. L'égalité avec Linux ou macOS n'est pas démontrée ; l'invariant 3 la garantit par construction (tri, `/`, casse), pas par un test.
- **Dates de modification** : leur comparaison avant et après dépend de la précision du système de fichiers ; si elle s'avère instable sous Windows, on se limitera à la liste et au contenu.
- **CI jamais observée** : le workflow existe, mais aucun de ses passages n'a été consulté depuis le début du projet.
