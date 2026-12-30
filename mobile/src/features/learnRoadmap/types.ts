/**
 * Content types for the general-Arabic roadmap (plan section 6). The content itself is static and
 * versioned in the app. These types only describe its shape; no lesson text or Arabic lives here.
 */

export interface Rule {
  id: string;
  unitId: string;
  teach: string[];
  examples: string[];
}

export interface Unit {
  id: string;
  levelId: number;
  title: string;
  /** Rule ids in this unit. */
  rules: string[];
  wordTopicIds: string[];
  checkId: string;
}

export interface Level {
  id: number;
  number: number;
  title: string;
  /** Unit ids in this level, in order. */
  units: string[];
}

export interface Word {
  lemma: string;
  arabic: string;
  english: string;
  topic: string;
  root: string;
  plural?: string;
  levelId: number;
}
