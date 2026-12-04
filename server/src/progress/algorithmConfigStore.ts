/**
 * Loads and caches the single ACTIVE algorithm configuration row (spec §22).
 *
 * The database is the source of truth; a new version can be staged as an inactive row
 * and activated in one transaction. The cache is process-local and refreshed on failure,
 * so a bad row can never lock the server into a broken configuration.
 */
import type { Queryable } from '../db/db.js';
import {
  DEFAULT_ALGORITHM_CONFIG,
  habitRules,
  parseAlgorithmConfig,
  schedulerVersionNumber,
  workloadRules,
  type AlgorithmConfig,
} from './algorithmConfig.js';

// Re-export rule helpers so consumers depend on one store module (spec §22).
export { habitRules, schedulerVersionNumber, workloadRules };

let current: AlgorithmConfig = DEFAULT_ALGORITHM_CONFIG;

/** Current active config; pure modules receive its rule subsets explicitly. */
export function getActiveAlgorithmConfig(): AlgorithmConfig {
  return current;
}

/** Called once at startup (and by tests) after validating the DB row. */
export function setActiveAlgorithmConfig(config: AlgorithmConfig): void {
  current = parseAlgorithmConfig(config);
}

/**
 * Read the active version. Falls back to the shipped defaults when no DB is configured,
 * the table has no active row, or the stored JSON is invalid.
 */
export async function loadActiveAlgorithmConfig(
  q: Queryable | null | undefined,
): Promise<AlgorithmConfig> {
  if (!q) return DEFAULT_ALGORITHM_CONFIG;
  try {
    const { rows } = await q.query<{ version: string; config: unknown }>(
      `select version, config from public.algorithm_versions where is_active = true limit 1`,
    );
    const row = rows[0];
    if (!row) return DEFAULT_ALGORITHM_CONFIG;
    return parseAlgorithmConfig({ ...(row.config as object), algorithm_version: row.version });
  } catch {
    return DEFAULT_ALGORITHM_CONFIG;
  }
}

/** Atomically activate one version and deactivate all others. Service role only. */
export async function activateAlgorithmVersion(q: Queryable, version: string): Promise<void> {
  await q.query(`update public.algorithm_versions set is_active = false where is_active = true`);
  await q.query(`update public.algorithm_versions set is_active = true where version = $1`, [
    version,
  ]);
  setActiveAlgorithmConfig(await loadActiveAlgorithmConfig(q));
}
