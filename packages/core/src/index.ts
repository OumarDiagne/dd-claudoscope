/**
 * Contrat public de `claudoscope-core`.
 *
 * Invariant : ce paquet n'importe aucun module `node:*` et ne fait aucune
 * entrée-sortie. Le CLI lit le disque et lui passe les fichiers et `exists`.
 */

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
  /** Vrai si le chemin (relatif à la racine, avec des `/`) existe, casse comprise. */
  readonly exists: (path: string) => boolean;
}

/**
 * Analyse les fichiers et renvoie les constats triés.
 * Socle : aucune règle n'est encore implémentée.
 */
export function lint(_input: LintInput): Finding[] {
  return [];
}
