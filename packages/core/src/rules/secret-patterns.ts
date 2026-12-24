/**
 * Motifs de secrets : liste fermée, chacun défini par un préfixe, un jeu de caractères et une
 * longueur pour limiter les faux positifs. Le préfixe générique `sk-` est volontairement exclu.
 *
 * Contrat d'un motif : l'expression est globale, et son premier groupe capture le préfixe
 * (la seule partie du secret que `core` laisse apparaître, suivie de `****`). Un motif peut
 * fournir `display` pour montrer autre chose : c'est le cas de la clé privée, dont l'en-tête
 * est un marqueur public et non le secret (le corps de la clé n'est jamais lu ni affiché).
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
  /** Texte montré dans le constat à la place de `<préfixe>****`. */
  readonly display?: (match: RegExpMatchArray) => string;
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
  // GitLab : jeton d'accès personnel, au moins 20 caractères après le préfixe.
  { id: "gitlab-token", name: "jeton GitLab", regex: /(?<!\w)(glpat-)[A-Za-z0-9_-]{20,}/g },
  // npm : jeton d'accès, 36 caractères après le préfixe.
  { id: "npm-token", name: "jeton npm", regex: /(?<!\w)(npm_)[A-Za-z0-9]{36}(?!\w)/g },
  // Anthropic : clé d'API, au moins 40 caractères après `sk-ant-` (`sk-` seul n'est pas un motif).
  {
    id: "anthropic-key",
    name: "clé d'API Anthropic",
    regex: /(?<!\w)(sk-ant-)[A-Za-z0-9_-]{40,}/g,
  },
  // Slack : jeton de bot, d'utilisateur, d'application, de renouvellement ou de configuration.
  { id: "slack-token", name: "jeton Slack", regex: /(?<!\w)(xox[baprs]-)[A-Za-z0-9-]{10,}/g },
  // Clé privée : l'en-tête suffit à la reconnaître ; le corps n'est pas lu.
  {
    id: "private-key",
    name: "clé privée",
    regex: /-----BEGIN (?:(?:RSA|EC|DSA|OPENSSH|PGP|ENCRYPTED) )?PRIVATE KEY(?: BLOCK)?-----/g,
    display: (match) => match[0],
  },
];

/** Motifs dont la valeur est à masquer ; les autres ne capturent qu'un marqueur public. */
const MASKED_PATTERNS = SECRET_PATTERNS.filter((pattern) => pattern.display === undefined);

/** Secret repéré dans un texte, en décalages (`end` exclu), et sa forme masquée. */
export interface SecretSpan {
  readonly start: number;
  readonly end: number;
  readonly masked: string;
}

/** Position de chaque secret à masquer de `text`. */
export function findSecrets(text: string): SecretSpan[] {
  return MASKED_PATTERNS.flatMap((pattern) =>
    [...text.matchAll(pattern.regex)].map((match) => ({
      start: match.index,
      end: match.index + match[0].length,
      masked: `${match[1] ?? ""}****`,
    })),
  );
}

/**
 * Remplace dans `text` chaque secret connu par `<préfixe>****`. `lint()` l'applique au
 * chemin et au message de tous les constats : une règle qui cite une cible du fichier ne peut donc pas divulguer un
 * secret (invariant 6). Un motif qui fournit `display` n'a rien à masquer : il ne capture qu'un
 * marqueur public.
 */
export function maskSecrets(text: string): string {
  return MASKED_PATTERNS.reduce((masked, pattern) => masked.replace(pattern.regex, "$1****"), text);
}
