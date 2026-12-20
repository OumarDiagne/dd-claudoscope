/**
 * Motifs de secrets : liste fermée, chacun défini par un préfixe, un jeu de caractères et une
 * longueur pour limiter les faux positifs. Le préfixe générique `sk-` est volontairement exclu.
 *
 * Contrat d'un motif : l'expression est globale, et son premier groupe capture le préfixe
 * (la seule partie du secret que `core` laisse apparaître, suivie de `****`).
 * Un motif ne se déclenche pas au milieu d'un mot plus long (`(?<!\w)`), et un motif de longueur
 * exacte ne se prolonge pas par un caractère de mot (`(?!\w)`).
 *
 * Ajouter un motif demande du code ici et une fixture : aucun autre motif ni aucune autre règle
 * n'est touché.
 */
export interface SecretPattern {
  /** Identifiant stable du motif. */
  readonly id: string;
  /** Nom lisible, repris dans le message du constat. */
  readonly name: string;
  readonly regex: RegExp;
}

export const SECRET_PATTERNS: readonly SecretPattern[] = [
  // AWS : `AKIA` puis 16 majuscules ou chiffres (20 caractères au total).
  { id: "aws-access-key", name: "clé d'accès AWS", regex: /(?<!\w)(AKIA)[A-Z0-9]{16}(?!\w)/g },
  // GitHub : jeton personnel, OAuth, utilisateur, serveur ou de renouvellement, 36 caractères.
  {
    id: "github-token",
    name: "jeton GitHub",
    regex: /(?<!\w)(gh[pousr]_)[A-Za-z0-9]{36}(?!\w)/g,
  },
  // GitHub : jeton à portée fine, au moins 22 caractères après le préfixe.
  {
    id: "github-fine-grained",
    name: "jeton GitHub à portée fine",
    regex: /(?<!\w)(github_pat_)\w{22,}/g,
  },
];
