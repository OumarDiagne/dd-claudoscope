# Phase 6 : la distribution

Ce fichier décrit le déroulé de la phase 6 des gates du [design doc](design-doc.md) (§6, et §3.3 pour la distribution). Il suit la même méthode que [tranche-verticale.md](tranche-verticale.md), [phase-2.md](phase-2.md), [phase-3.md](phase-3.md) et [phase-4-5.md](phase-4-5.md). En cas de divergence, le design doc prime.

C'est la seule phase dont une partie **n'est pas faisable par Claude** : la publication est une action humaine (règle du design doc, et mes règles de permission interdisent `npm publish` et `pnpm publish`). Le plan sépare donc ce qui se prépare et se prouve ici, de ce que tu exécutes toi-même.

## Objet et cible

**Gate 6 (§6)** :
- dans un dossier vierge **sans réseau**, les deux tarballs installés puis `npx claudoscope` reproduisent les snapshots ;
- après la publication (action humaine), `pnpm add @oumardiagne/claudoscope` avec un token `read:packages` fait de même.

## Invariants applicables

- **Invariant 4** : aucun accès réseau, aucune exécution de code du dépôt analysé. La démonstration « sans réseau » porte sur l'installation ; à l'exécution, c'est cet invariant qui garantit l'absence de réseau.
- **Invariant 9** : les snapshots existants ne changent pas, et ce sont eux qu'on reproduit.
- **Versions synchronisées** : `packages/core/package.json`, `packages/cli/package.json` et `packages/cli/src/version.ts` changent toujours ensemble (deux tests le vérifient).

## Où en est-on déjà

| Élément | État |
|---|---|
| Tarballs | `pnpm -r pack` produit `core` et le CLI ; contenu vérifié pendant la tranche D (dist, LICENSE, `package.json`, `workspace:*` remplacé par `0.0.0`) |
| Installation des tarballs | Réussie dans un dossier vierge, `npx --no-install claudoscope` reproduit les snapshots, codes 1, 0 et 2 compris. **Mais avec accès réseau** (mdast téléchargé) : le critère « sans réseau » n'est pas encore démontré |
| Métadonnées | `repository` (URL du dépôt et dossier), `publishConfig.registry`, `engines`, licence : en place dans les deux paquets. `.npmrc` du dépôt : scope `@oumardiagne` vers GitHub Packages, `engine-strict=true` |
| Version | `0.0.0` aux trois endroits au début de la phase ; `0.1.0` depuis I1 |
| Dépôt distant | `origin` est `https://github.com/OumarDiagne/dd-claudoscope.git`, qui correspond au champ `repository`. La branche distante `origin/main` est restée au commit `06efb8b` (fin de la première tranche) : **les phases 2 à 5 et leurs 15 commits ne sont pas encore envoyés** (constat fait au moment de rédiger ce plan) |
| CI | Le workflow existe (`verify`, puis dogfooding) mais n'a jamais été consulté |

## Décisions à valider

1. **Numéro de version** : recommandation **`0.1.0`**, première version utilisable, qui laisse la place à des changements avant un `1.0.0`. Autres choix : rester à `0.0.0` (GitHub Packages l'accepte, mais le numéro ne dit rien) ou `1.0.0` (promet une stabilité de la surface que personne n'a encore éprouvée). Une version publiée ne peut pas être republiée : en cas d'oubli, il faudra passer à la suivante.
2. **Preuve « sans réseau »** : recommandation **procédure manuelle documentée, exécutée une fois**, avec `npm install --offline` (npm échoue au lieu d'aller sur le réseau, ce qui prouve l'absence d'accès), pas un test dans `pnpm verify`. Un test automatique dépendrait du cache npm de la machine et ralentirait la CI. Limite : le mode hors-ligne exige que les dépendances (mdast et ses sous-dépendances) soient déjà dans le cache npm ; si elles n'y sont pas, il faut d'abord une installation en ligne qui remplit le cache.
3. **Garde-fou de l'invariant 4** : recommandation **ajouter un test d'architecture** qui échoue si le code source de `core` ou du CLI importe un module réseau (`node:http`, `node:https`, `node:net`, `node:dns`, `node:tls`, `node:child_process`) ou appelle `fetch`. Il rend le « sans réseau à l'exécution » vérifiable, pas seulement affirmé. Le CLI n'a aucune raison d'en avoir besoin.
4. **README par paquet** : recommandation **non**. Le `README.md` de la racine suffit en v1 (aucun mécanisme de documentation par paquet n'est prévu, et `files` ne liste que `dist` et `LICENSE`).
5. **Section « Installation » du README** : recommandation **oui**, à écrire avant la publication : les deux installations (deux tarballs, ou registre avec `.npmrc` et token), sans jamais écrire un token.
6. **Envoi du dépôt** : l'envoi des commits en retard vers GitHub est une action sortante, donc **à toi**, ou sur ton accord explicite. Recommandation : l'envoyer avant la publication, pour que la CI valide les phases 2 à 5 sous Windows avant de figer une version.

## Méthode

Un commit par étape faisable ici, `pnpm verify` vert à chaque fois, commits sur `main`. Aucun token ne figure jamais dans un fichier du dépôt ni dans une commande que j'écris : seul le `.npmrc` de ton poste le contient. Les procédures de test se font dans un dossier hors du dépôt, avec un `package.json` créé au préalable et `npm prefix` vérifié (une installation lancée sans `package.json` remonterait vers un autre projet de ton dossier personnel).

## Avancement

| Étape | Contenu | Qui | État |
|---|---|---|---|
| I1 | Numéro de version aux trois endroits, tarballs régénérés et contenu vérifié | Claude | fait |
| I2 | Garde-fou réseau (test d'architecture) et démonstration `--offline` des deux tarballs | Claude | fait |
| I3 | Section « Installation » du README, documentation et mise à jour du suivi | Claude | fait |
| I4 | Envoi du dépôt, vérification de la CI, publication de `core` puis du CLI, accès, essai avec token | Toi (Claude guide) | à faire |

I1 est terminée : la version `0.1.0` est en place dans `packages/core/package.json`, `packages/cli/package.json` et `packages/cli/src/version.ts` (les deux tests de concordance passent) ; `pnpm verify` est vert (354 tests). `pnpm -r pack` a produit `oumardiagne-claudoscope-core-0.1.0.tgz` (8 498 octets) et `oumardiagne-claudoscope-0.1.0.tgz` (5 342 octets). Le tarball de `core` ne contient que `LICENSE`, `package.json` et `dist` (fichiers `.js` et `.d.ts`) ; celui du CLI, `LICENSE`, `package.json` et les six fichiers de `dist` (dont `bin.js`). Aucun test, aucune source, aucun fichier de configuration. Dans le `package.json` du CLI, la dépendance sur `core` est devenue `0.1.0` exacte (plus de `workspace:*`) ; `core` n'a pour dépendance que `mdast-util-from-markdown`. Le binaire compilé affiche `0.1.0`. La prochaine étape est I2.

## I1. Version et tarballs

- Passer les trois fichiers à la version choisie (décision 1) ; les deux tests de concordance doivent rester verts.
- `pnpm -r pack` vers un dossier hors du dépôt ; vérifier le contenu de chaque tarball (`dist`, `LICENSE`, `package.json`) et que la dépendance du CLI sur `core` est devenue la version exacte, et non `workspace:*`.
- Vérifier que `--version` affiche la nouvelle version.

**Jalon** : `pnpm verify` vert, tarballs au bon numéro, contenu propre (aucun fichier de test, de source ou de configuration dedans).

I2 est terminée.

- **Garde-fou** : `test/architecture.test.ts` interdit dans les sources de `core` et du CLI les modules `http`, `https`, `http2`, `net`, `tls`, `dns`, `dgram`, `child_process`, `cluster`, `worker_threads`, `vm` et `inspector` (avec ou sans `node:`, sous-chemins compris), ainsi que `fetch(`, `eval(`, `new Function`, `new WebSocket`, `new XMLHttpRequest`, `new EventSource` et `new Worker`. Il vérifie aussi que les dépendances de production sont exactement celles attendues (`core` : mdast ; CLI : `core`). Le détecteur est éprouvé sur 8 sources fautives et 3 sources saines. `pnpm verify` : 385 tests (+31), couverture inchangée.
- **Démonstration hors ligne** : dossier vierge hors du dépôt (`package.json` créé d'abord, `npm prefix` vérifié), puis `npm install --offline --no-audit --no-fund` des deux tarballs `0.1.0` ensemble : 37 paquets installés en moins d'une seconde, depuis le cache npm. Avec `--offline`, npm échoue au lieu d'aller sur le réseau : l'installation n'a donc pas pu en utiliser.
- **Reproduction des snapshots** : un script de comparaison (hors du dépôt) écrit les fixtures fautive et saine, lance le binaire installé et compare à `e2e.test.ts.snap`. Les cinq cas sont identiques : fautive en texte et en JSON (code 1, sortie égale au snapshot), saine en texte et en JSON (code 0, `0 erreur(s), 0 avertissement(s)` et `[]`), option inconnue (code 2). `npx --no-install claudoscope --version` affiche `0.1.0`, et `npx` sur la fixture fautive rend `3 erreur(s), 0 avertissement(s)`.
- **Limite** : la machine avait accès au réseau, c'est `--offline` qui l'a écarté. Le cache npm contenait déjà mdast et ses dépendances ; sur un poste sans ce cache, la première installation doit se faire en ligne.

Le gate 6, première moitié, est passé. La prochaine étape est I3.

## I2. Garde-fou réseau et démonstration hors-ligne

- Test d'architecture de l'invariant 4 (décision 3), avec une vérification qu'il détecte bien un `import "node:https"` ajouté artificiellement dans une copie de source.
- Dossier vierge hors du dépôt, avec son `package.json` ; `npm install --offline` des deux tarballs ensemble ; `npx --no-install claudoscope` sur les fixtures des tests (fautive, saine, usage invalide) : les sorties texte et JSON sont comparées aux snapshots, les codes valent 1, 0 et 2.
- Si le cache npm ne contient pas les dépendances, le dire clairement : le critère « sans réseau » n'est alors démontré qu'après une première installation en ligne qui remplit le cache.

**Jalon** : gate 6, première moitié, passé et consigné avec les commandes exactes et leurs résultats.

I3 est terminée : le `README.md` a une section « Installation » (deux tarballs, ou GitHub Packages avec jeton `read:packages` et `.npmrc`, jamais de jeton écrit) ; `CLAUDE.md` indique que la phase 6 est préparée et que la publication est humaine ; le glossaire gagne « GitHub Packages », « Registre », « Tarball » et « Token » ; la section I4 ci-dessous contient les commandes exactes, avec des valeurs fictives. Il ne reste que l'étape I4, qui est la tienne.

## I3. Documentation

- README : section « Installation » (décision 5).
- `CLAUDE.md` : état du projet, prochaine étape, rappel que la publication est humaine.
- Glossaire : « tarball », « registre », « token » si nécessaires, pour les non-développeurs.
- Ce suivi.

**Jalon** : documents à jour, aucun token ni valeur secrète écrit en toutes lettres.

## I4. Publication (humaine)

Étapes à exécuter par toi, dans cet ordre. Je prépare la liste des commandes exactes avec des valeurs fictives, mais je ne les lance pas.

1. Envoyer les commits sur GitHub, puis constater que la CI est verte (`verify`, dogfooding, arbre inchangé). C'est aussi le moment de constater le gate 5 en CI.
2. Créer un jeton d'accès personnel classique avec les droits `write:packages` et `read:packages`, et l'écrire dans le `.npmrc` de ton dossier personnel (jamais dans le dépôt, qui n'a que l'association scope-registre).
3. Publier **`core` en premier**, puis le CLI (`workspace:*` devient une version exacte au `pack`, donc le CLI doit trouver `core` déjà publié).
4. Dans les paramètres de chaque paquet sur GitHub, donner l'accès aux personnes qui l'installeront (les deux paquets).
5. Essai final : dossier vierge, `.npmrc` avec le scope et un jeton `read:packages`, `pnpm add @oumardiagne/claudoscope`, puis `npx claudoscope` : mêmes sorties que les snapshots.

### Commandes (valeurs fictives entre chevrons)

À lancer dans PowerShell, une par une. Le jeton ne s'écrit jamais dans le dépôt, ni dans un message, ni dans une commande : seulement dans le `.npmrc` de ton dossier personnel.

**1. Envoyer le dépôt et attendre la CI**

```powershell
git push origin main
```

Puis ouvrir l'onglet « Actions » du dépôt `OumarDiagne/dd-claudoscope` : le workflow `ci` doit être vert (vérification, dogfooding, arbre inchangé). S'il est rouge, on corrige avant toute publication.

**2. Jeton et `.npmrc` personnel**

Sur GitHub : Paramètres, Paramètres de développeur, Jetons d'accès personnels, Jetons (classique), avec les droits `write:packages` et `read:packages`. Puis ajouter cette ligne au `.npmrc` de ton dossier personnel :

```text
//npm.pkg.github.com/:_authToken=<TON_JETON>
```

**3. Empaqueter depuis le commit envoyé, puis publier `core` avant le CLI**

```powershell
pnpm -r pack --pack-destination <DOSSIER_DES_TARBALLS>
npm publish <DOSSIER_DES_TARBALLS>\oumardiagne-claudoscope-core-0.1.0.tgz
npm publish <DOSSIER_DES_TARBALLS>\oumardiagne-claudoscope-0.1.0.tgz
```

On publie les tarballs eux-mêmes (ceux qu'on peut tester avant) ; le registre est lu dans le `publishConfig` de leur `package.json`. Si la publication de `core` échoue, on ne publie pas le CLI.

**4. Accès**

Sur GitHub, dans la page de chaque paquet : « Package settings », puis ajouter les personnes ou les équipes autorisées à l'installer, pour **les deux** paquets.

**5. Essai final, dans un dossier vierge**

```powershell
mkdir <DOSSIER_ESSAI>; cd <DOSSIER_ESSAI>
npm init -y
```

Ajouter au `.npmrc` du dossier la ligne `@oumardiagne:registry=https://npm.pkg.github.com` (le jeton `read:packages` est déjà dans le `.npmrc` personnel), puis :

```powershell
pnpm add @oumardiagne/claudoscope
npx claudoscope --version
```

La version doit être `0.1.0`. Ensuite, comparer avec une fixture fautive et une fixture saine : mêmes sorties que les snapshots, codes 1, 0 et 2. Je peux fournir un script de comparaison (celui de I2) si tu me donnes le dossier de l'essai.

**Jalon** : gate 6 passé en entier. Je ne peux pas l'observer moi-même (mes règles m'interdisent de lire `~/.npmrc` et de publier) : tu me communiques le résultat de l'essai final, et je consigne le résultat dans ce suivi.

## Hors périmètre

- Publication sur le npm public, action CI distribuée, automatisation de la publication (non-objectifs du design doc).
- Journal des changements, versions automatiques (Changesets), bundler.
- Tout changement de format de sortie ou d'identifiants de règles.

## Points à confirmer hors gates

Ces points ne bloquent aucun gate, mais ils méritent un avis avant de diffuser l'outil à d'autres personnes :

- **Formats des motifs de secrets** : aucun accès réseau ici pour confirmer les longueurs auprès de la documentation de chaque service.
- **Ancre `#` dans un import** : l'outil la retire avant de vérifier le fichier ; à comparer au comportement réel de Claude Code.
- **Bruit des `@nom`** : une mention du genre `@nom` dans un texte est lue comme un import et signalée si aucun fichier ne porte ce nom.
- **Commentaire HTML qui traverse une ligne vide** : cas limite à observer.
- **Publication irréversible** : une version publiée sur GitHub Packages ne se remplace pas ; mieux vaut avoir validé les points ci-dessus avant d'envoyer la `0.1.0`.
