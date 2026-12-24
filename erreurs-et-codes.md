# Erreurs, règles et codes de retour

Référence de ce que Claudoscope peut afficher et du code de retour qui en résulte. Les messages sont ceux du code ; si un message change, ce fichier doit changer avec lui (les formats sont protégés par des snapshots, invariant 9).

Une ligne de constat se lit ainsi :

```text
chemin:ligne:colonne  gravité  règle  message
```

## 1. Règles : constats sur les fichiers `CLAUDE.md`

L'identifiant est le nom stable de la règle (colonne « règle » de la sortie). Il n'existe pas de code numérique.

| Règle | Gravité | Ce qu'elle détecte | Message | Position |
|---|---|---|---|---|
| `dead-import` | erreur | Un import `@chemin` qui ne mène à aucun fichier | `Import mort : « @docs/absent.md » ne mène à aucun fichier (docs/absent.md).` | le `@` |
| `secret` | erreur | Une clé ou un jeton connu écrit en clair (valeur masquée) | `Secret détecté : jeton GitHub (ghp_****).` | début du secret |
| `dead-link` | avertissement | Un lien Markdown vers un `.md` inexistant | `Lien mort : « docs/guide.md#install » ne mène à aucun fichier (docs/guide.md).` | le `[` |
| `max-lines` | avertissement | Un fichier de plus de N lignes (200 par défaut, réglable par `--max-lines`) | `Fichier trop long : 201 lignes (maximum 200).` | ligne N + 1, colonne 1 |

Un secret connu présent dans une cible citée par `dead-import` ou `dead-link` est masqué lui aussi (`ghp_****`), de même qu'un secret présent dans le chemin du `CLAUDE.md`. Une cible qui sort du dépôt par un lien symbolique n'est pas vérifiée, donc jamais signalée.

Le chemin entre parenthèses est celui où Claudoscope a cherché le fichier, une fois résolu depuis le `CLAUDE.md` concerné.

### Familles de la règle `secret`

Elles portent toutes l'identifiant `secret` ; seul le nom dans le message change. Le message n'affiche que le début de la valeur, suivi de `****`.

| Nom dans le message | Début affiché |
|---|---|
| clé d'accès AWS | `AKIA` |
| jeton GitHub | `ghp_`, `gho_`, `ghu_`, `ghs_` ou `ghr_` |
| jeton GitHub à portée fine | `github_pat_` |
| jeton GitLab | `glpat-` |
| jeton npm | `npm_` |
| clé d'API Anthropic | `sk-ant-` |
| jeton Slack | `xoxb-`, `xoxa-`, `xoxp-`, `xoxr-` ou `xoxs-` |
| clé privée | l'en-tête `-----BEGIN … PRIVATE KEY-----` (le corps n'est jamais lu) |

## 2. Erreurs d'usage : refus avant l'analyse

Elles sont écrites sur la sortie d'erreur, préfixées par `claudoscope : `, et donnent toujours le code 2. Aucune analyse n'est lancée.

| Cause | Message |
|---|---|
| Option inconnue | `option inconnue : --x` |
| Option sans sa valeur, ou suivie d'un argument qui commence par `-` | `l'option --x attend une valeur` |
| Valeur donnée à une option qui n'en prend pas | `l'option --x n'accepte pas de valeur` |
| `--format` invalide | `format inconnu « x » (attendu : text ou json)` |
| `--fail-on` invalide | `--fail-on inconnu « x » (attendu : error ou warn)` |
| `--max-lines` invalide | `--max-lines attend un entier strictement positif (reçu : « x »)` |
| Plusieurs chemins | `un seul chemin est accepté` |
| Le chemin n'est pas un dossier | `ce chemin n'est pas un dossier : <chemin>` |
| Le chemin est inaccessible | `chemin illisible : <chemin>` |
| Un dossier ne peut pas être lu | `dossier illisible : <dossier>` |
| Un fichier ne peut pas être lu | `fichier illisible : <fichier>` |
| Exception inattendue | `erreur interne : <détail>` |

## 3. Codes de retour

| Code | Sens |
|---|---|
| `0` | Aucun constat n'atteint le seuil de `--fail-on`. |
| `1` | Au moins un constat atteint le seuil de `--fail-on`. |
| `2` | Erreur d'usage (section 2) ou erreur interne. |

Le seuil dépend de `--fail-on` :

| Option | Gravités qui font échouer (code 1) |
|---|---|
| `--fail-on error` (défaut) | les erreurs seulement |
| `--fail-on warn` | les erreurs et les avertissements |

Avec `--fail-on error`, un dépôt qui n'a que des avertissements sort donc avec 0 : ils sont affichés, mais ne font pas échouer.

Si le programme qui lit la sortie s'arrête avant la fin (`claudoscope | head`), le code reste celui de l'analyse.

## 4. Dernière ligne de la sortie texte

Après les constats, une ligne vide puis le bilan :

```text
2 erreur(s), 1 avertissement(s)
```

Sans aucun constat, seul le bilan est affiché (`0 erreur(s), 0 avertissement(s)`).
