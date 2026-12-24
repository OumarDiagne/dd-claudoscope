/**
 * Types du contrat de `claudoscope-core`, réexportés par `index.ts`.
 * Ils vivent à part pour que les règles les importent sans cycle avec `lint()`.
 */
import type { Link, TextZone } from "./parse.js";

/** Gravité d'un constat ; ce sont les valeurs que compare `--fail-on`. */
export type Severity = "error" | "warn";

/** Un constat produit par une règle. */
export interface Finding {
  readonly ruleId: string;
  readonly severity: Severity;
  /** Chemin relatif à la racine du dépôt, avec des `/`. */
  readonly path: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

/** Un fichier à analyser. */
export interface SourceFile {
  /** Chemin relatif à la racine du dépôt, avec des `/`. */
  readonly path: string;
  readonly content: string;
}

/** Entrée de `lint()`. */
export interface LintInput {
  readonly files: readonly SourceFile[];
  /**
   * Vrai si le chemin (relatif à la racine, avec des `/`) existe, casse comprise, ou s'il sort du
   * dépôt par un lien symbolique et n'est donc pas vérifié (invariant 10).
   */
  readonly exists: (path: string) => boolean;
  /** Seuil de `max-lines` ; `DEFAULT_MAX_LINES` quand il est absent. */
  readonly maxLines?: number | undefined;
}

/** Ce qu'une règle reçoit pour un fichier. */
export interface RuleContext {
  readonly path: string;
  /** Contenu normalisé (sans BOM, fins de ligne LF). */
  readonly source: string;
  /** Zones de texte hors code et hors HTML, en décalages dans `source`. */
  readonly zones: readonly TextZone[];
  /** Liens Markdown hors code et hors HTML, en décalages dans `source`. */
  readonly links: readonly Link[];
  readonly exists: (path: string) => boolean;
  /** Nombre maximal de lignes autorisé (valeur par défaut déjà appliquée). */
  readonly maxLines: number;
}

/** Une règle : identifiant stable, gravité, documentation d'une ligne et `check` pur. */
export interface Rule {
  readonly id: string;
  readonly severity: Severity;
  readonly docs: string;
  check(ctx: RuleContext): Finding[];
}
