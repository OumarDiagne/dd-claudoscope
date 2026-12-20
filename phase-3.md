# Phase 3 : la règle `secret`

Ce fichier décrit le déroulé de la phase 3 des gates du [design doc](design-doc.md) (§6). Il suit la même méthode que [tranche-verticale.md](tranche-verticale.md) et [phase-2.md](phase-2.md). En cas de divergence, le design doc prime.

## Objet et cible

La phase 3 ajoute la règle `secret` : elle détecte dans un `CLAUDE.md` les clés et jetons commités, sans jamais les afficher en clair. C'est une règle de gravité `error` : le code de retour vaut 1 dès le mode par défaut.

**Cible (gate 3, §6)** :
- chaque motif est détecté, y compris dans un bloc de code ou un commentaire HTML, et le code vaut 1 ;
- la valeur brute n'apparaît jamais dans la sortie, ni en texte ni en JSON.

## Invariants applicables

Ceux des phases précédentes (voir [.claude/rules/claudoscope-core.md](.claude/rules/claudoscope-core.md)), et en particulier :

- **Invariant 6** : un secret n'apparaît jamais en clair dans un constat ; le masquage se fait dans `core`.
- **Invariant 7** : chaque motif a une fixture saine et une fixture fautive ; ajouter un motif ne modifie aucune autre règle ni aucun autre motif.
- **Invariant 9** : les snapshots existants ne changent pas.

## Décisions actées

1. **Longueur** : exacte quand le format est stable (AWS 20 caractères, GitHub 36, npm 36), minimale et conservatrice quand il varie (GitLab, Anthropic, Slack, jeton GitHub à portée fine).
2. **Contenu d'un constat** : le nom du motif, le préfixe masqué et la position du début, par exemple `Secret détecté : jeton GitHub (ghp_****).` La longueur et toute partie de la valeur au-delà du préfixe n'apparaissent jamais.
3. **Bordures** : un motif ne se déclenche pas au milieu d'un mot plus long, et un motif de longueur exacte ne se prolonge pas par un caractère valide.

Autres choix : la règle lit tout le fichier (code et commentaires HTML compris) ; le préfixe générique `sk-` est exclu ; il n'y a pas de détection par entropie ni de mécanisme pour ignorer un faux positif (non-objectifs de la v1).

## Motifs

Liste fermée. Les formats viennent des conventions publiques de chaque service et sont à confirmer (aucun accès réseau dans ce projet) : chaque motif est un point unique du code et de sa fixture.

| Famille | Préfixe affiché | Forme reconnue |
|---|---|---|
| AWS | `AKIA****` | `AKIA` puis 16 majuscules ou chiffres (20 caractères au total) |
| GitHub | `ghp_****` (aussi `gho_`, `ghu_`, `ghs_`, `ghr_`) | préfixe puis 36 lettres ou chiffres |
| GitHub, portée fine | `github_pat_****` | préfixe puis au moins 22 caractères `[A-Za-z0-9_]` |
| GitLab | `glpat-****` | préfixe puis au moins 20 caractères `[A-Za-z0-9_-]` |
| npm | `npm_****` | préfixe puis 36 lettres ou chiffres |
| Anthropic | `sk-ant-****` | préfixe puis au moins 40 caractères `[A-Za-z0-9_-]` |
| Slack | `xoxb-****` (aussi `xoxp-`, `xoxa-`, `xoxr-`, `xoxs-`) | préfixe puis au moins 10 caractères `[A-Za-z0-9-]` |
| Clé privée | `-----BEGIN … PRIVATE KEY-----` | l'en-tête seul (RSA, EC, DSA, OPENSSH, PGP ou sans type) |

## Méthode

Un commit par étape, `pnpm verify` vert à chaque fois, commits sur `main`. Les faux secrets des tests sont assemblés par concaténation : aucune valeur complète ne vit dans le dépôt. Les documents (dont celui-ci et le glossaire) n'écrivent que des préfixes masqués.

## Avancement

| Étape | Contenu | État |
|---|---|---|
| G1 | Moteur de détection, règle `secret`, motifs AWS et GitHub | fait |
| G2 | Motifs GitLab, npm, Anthropic, Slack et clés privées | fait |
| G3 | Bout en bout, non-fuite et documentation | fait |

La phase 3 est terminée : le gate 3 passe. Les rendus texte et JSON sont figés par snapshot, qui ne montre que des préfixes masqués. Pour l'en-tête de clé privée, le snapshot le remplace par un marqueur : le fichier de snapshot est dans le dépôt, et il ne doit contenir aucun motif de secret en toutes lettres. La prochaine étape est la phase 4 (déterminisme et couverture).

## G1. Moteur et premiers motifs (`core`)

- Table de motifs (`rules/secret-patterns.ts`) : identifiant, nom lisible, préfixe affiché, expression. Un motif se décrit sans toucher au moteur.
- Règle `secret` (`rules/secret.ts`, gravité `error`) : parcourt tout le source normalisé, un constat par occurrence, à la position du début du secret. Le message ne contient que le nom du motif et le préfixe masqué.
- Ajout au registre `RULES`, sans modifier les autres règles.
- Motifs AWS et GitHub.

**Jalon** : tests unitaires verts : chaque motif détecté (fixture fautive assemblée par concaténation), valeur trop courte, mauvais jeu de caractères ou mot plus long non détectés (fixture saine), position exacte, plusieurs secrets sur une ligne ou un fichier, secret dans un bloc de code et dans un commentaire HTML, CRLF identique à LF.

## G2. Autres motifs (`core`)

- GitLab, npm, Anthropic, Slack et clés privées, chacun avec sa fixture saine et sa fixture fautive.
- Vérification que le préfixe générique `sk-` n'est pas détecté.

**Jalon** : mêmes grilles de tests pour chaque motif ; aucune règle ni aucun motif existant modifié.

## G3. Bout en bout et non-fuite

- Fixture temporaire avec un secret de chaque famille : rendus texte et JSON figés par snapshot, qui ne montrent que des préfixes masqués. Les snapshots existants ne changent pas.
- Preuve de non-fuite : la valeur brute du secret n'apparaît ni dans le texte, ni dans le JSON, ni dans la sortie d'erreur.
- Gate 3 : un secret dans un bloc de code et dans un commentaire HTML donne le code 1.
- Dogfooding de contrôle : `claudoscope --fail-on warn` à la racine sort avec le code 0.
- Mise à jour du `CLAUDE.md`, du glossaire (terme « Secret ») et de ce suivi.

**Jalon** : gate 3 du design doc passé.

## Hors périmètre

- Les clés sans préfixe (par exemple la clé secrète AWS de 40 caractères) : elles exigeraient une détection par entropie, un non-objectif de la v1.
- Un mécanisme pour ignorer un faux positif (commentaire d'exception, fichier de configuration).
- Le déterminisme complet, la couverture à 90 %, le dogfooding formel et la distribution (phases 4 à 6).

## Points ouverts à surveiller

- **Formats des motifs** : à confirmer auprès de la documentation de chaque service. Une longueur exacte fausse manquerait de vraies clés ; un minimum trop bas risquerait des faux positifs.
- **Exemples de clés dans un `CLAUDE.md`** : sans mécanisme d'exception, un exemple de clé complète serait signalé. Il doit être écrit avec un préfixe masqué (`AKIA****`).
