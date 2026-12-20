# Glossaire

Ce fichier explique en quelques mots les termes techniques que l'on rencontre dans le projet Claudoscope. Il s'adresse à celles et ceux qui utilisent l'outil sans être développeurs. Les termes sont classés par ordre alphabétique.

| Terme | Définition |
|---|---|
| **Biome** | Outil qui relit le code du projet pour y repérer les fautes de style et le remet en forme automatiquement. Il joue le rôle d'un correcteur orthographique pour le code. |
| **CI** | Intégration continue : un robot (ici GitHub Actions) qui relance automatiquement les vérifications à chaque envoi de code et refuse le résultat si l'une échoue. Il se fie au **code de retour** des commandes. |
| **CLAUDE.md** | Fichier de consignes écrit en Markdown, que Claude Code charge automatiquement au début d'une session. C'est ce que Claudoscope vérifie. |
| **Claudoscope** | Outil qui vérifie les fichiers `CLAUDE.md` d'un dépôt : imports et liens morts, fichiers trop longs, secrets commités. Il fonctionne en local, hors ligne et donne toujours le même résultat pour les mêmes fichiers. |
| **CLI** | Abréviation de « command-line interface », une interface en ligne de commande. C'est la partie de Claudoscope que l'on lance dans un terminal : elle lit le dépôt, affiche le résultat et fixe le code de retour. |
| **Code de retour** | Nombre qu'une commande renvoie en se terminant, lu par les scripts et la CI. Pour Claudoscope : `0` si rien n'atteint le seuil, `1` si au moins un constat l'atteint, `2` en cas d'erreur d'usage ou d'erreur interne. |
| **Constat** | Un problème signalé par une règle (`Finding` dans le code). Il indique le fichier, la ligne, la colonne, la gravité et un message. |
| **Core** | Le « moteur » de Claudoscope : le paquet qui contient les règles et la logique d'analyse. Il ne lit jamais le disque lui-même, ce qui le rend simple à tester. |
| **Dépôt** | Le dossier d'un projet dont l'historique est suivi avec Git. Claudoscope analyse le dépôt indiqué, ou le dossier courant par défaut. |
| **Design doc** | Le fichier `design-doc.md`, document de référence du projet : ce que l'outil fait et ne fait pas, son architecture, ses règles et les critères de validation. |
| **Dogfooding** | Usage de son propre outil sur son propre projet (« manger sa propre cuisine »). Ici, lancer Claudoscope sur le `CLAUDE.md` de Claudoscope pour vérifier qu'il passe sans reproche. |
| **`--fail-on`** | Option qui fixe à partir de quelle gravité la commande renvoie le code `1` : `error` par défaut, ou `warn` pour un contrôle strict. On la choisit dans la commande, par exemple dans le fichier de la CI. |
| **Finding** | Nom anglais du **constat**, utilisé dans le code et dans le JSON : c'est le type `Finding`, avec les champs `ruleId`, `severity`, `path`, `line`, `column` et `message`. Le moteur (**core**) renvoie une liste de `Finding` triée, toujours dans le même ordre. |
| **Fixtures** | Jeux d'exemple fabriqués pour les tests, en général un dépôt sain et un dépôt fautif. Ils sont créés dans un dossier temporaire pendant le test, puis effacés. |
| **Gate** | « Porte de validation » : un critère observable à satisfaire avant de passer à l'étape suivante. Le design doc en fixe un par phase du projet. |
| **GitHub Packages** | Service de GitHub qui héberge des paquets, ici les deux paquets de Claudoscope. Il est privé : pour installer, il faut un **jeton d'accès** et avoir reçu l'accès aux paquets. |
| **Gravité** | Niveau d'importance d'un constat : **erreur** (`error`, quelque chose est cassé) ou **avertissement** (`warn`, à corriger mais non bloquant par défaut). |
| **Import** | Ligne d'un `CLAUDE.md` qui commence par `@` suivi d'un chemin, par exemple `@docs/regles.md`, et demande à Claude Code d'inclure ce fichier. Il est « mort » si le fichier n'existe pas. |
| **Linter** | Programme qui analyse des fichiers sans les exécuter et signale les problèmes qu'il y trouve. Claudoscope est un linter pour les fichiers `CLAUDE.md`. |
| **node_modules** | Dossier où sont installées les bibliothèques dont le projet dépend. On ne le modifie jamais à la main, et Claudoscope ne l'analyse pas. |
| **npm** | Gestionnaire de paquets livré avec Node.js : il installe, met à jour et publie les bibliothèques JavaScript. |
| **npx** | Commande de npm qui lance directement un outil sans l'installer au préalable, par exemple `npx claudoscope` dans le dossier de votre projet. |
| **pnpm** | Gestionnaire de paquets alternatif à npm, utilisé dans ce projet pour installer les dépendances et lancer les commandes comme `pnpm verify`. |
| **Registre** | Serveur qui stocke des paquets et les distribue à ceux qui les installent. Le registre public de npm est le plus connu ; Claudoscope utilise celui de **GitHub Packages**, configuré dans le fichier `.npmrc`. |
| **Règles** | Contrôles individuels de Claudoscope : `dead-import`, `max-lines`, `dead-link` et `secret`. Chacune a un nom stable et une gravité. |
| **Secret** | Clé, jeton ou mot de passe qui donne accès à un service (AWS, GitHub, Slack…). Claudoscope en reconnaît plusieurs familles par leur préfixe et n'affiche jamais que ce préfixe suivi de `****`, jamais la valeur. |
| **Snapshot** | Instantané d'une sortie attendue, enregistré dans un fichier. Le test échoue si la sortie change, pour que toute modification de format soit volontaire. |
| **Tarball** | Archive `.tgz` qui contient un paquet prêt à installer. Claudoscope en produit deux (`core` et le CLI) avec `pnpm -r pack`, qui s'installent ensemble, même sans connexion à un registre. |
| **Token** (jeton d'accès) | Longue suite de caractères qui joue le rôle d'un mot de passe pour un programme. Pour installer depuis GitHub Packages, il faut un jeton avec le droit `read:packages`. Il se range dans le `.npmrc` de votre dossier personnel, jamais dans un dépôt. C'est un **secret** : Claudoscope le signalerait s'il apparaissait dans un `CLAUDE.md`. |
| **Tranche verticale** | Manière de construire un logiciel en réalisant une petite fonctionnalité de bout en bout (lecture, analyse, affichage) plutôt que couche par couche. La première tranche de Claudoscope est la règle `dead-import`, décrite dans [tranche-verticale.md](tranche-verticale.md). |
| **Vitest** | Outil qui exécute les tests automatiques du projet, mesure la part du code qu'ils couvrent et compare les sorties à des **snapshots**. |
