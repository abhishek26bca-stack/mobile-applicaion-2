/**
 * Shared search and advanced filter definitions for the native plant catalogue.
 *
 * Every filter option defines BOTH its SQL `LIKE` pattern group and its pure JS
 * matcher from the exact same `PatternGroup` object so repository queries and
 * in-memory live-count previews always agree.
 */

export type SunlightFilter = 'Full sun' | 'Partial shade' | 'Full shade';

export interface SunlightFilterOption {
  value: SunlightFilter;
  label: string;
}

export const SUNLIGHT_FILTER_OPTIONS: readonly SunlightFilterOption[] = [
  { value: 'Full sun', label: 'Full Sun' },
  { value: 'Partial shade', label: 'Partial Shade' },
  { value: 'Full shade', label: 'Full Shade' },
];

export const SOIL_FILTER_OPTIONS = [
  'Loam',
  'Clay',
  'Sandy',
  'Rocky & Gravelly',
  'Humus & Organic',
] as const;
export type SoilFilter = (typeof SOIL_FILTER_OPTIONS)[number];

export const WATER_FILTER_OPTIONS = [
  'Low',
  'Low to moderate',
  'Moderate',
  'High',
] as const;
export type WaterFilter = (typeof WATER_FILTER_OPTIONS)[number];

export const ENVIRONMENT_FILTER_OPTIONS = [
  'Prairies & Meadows',
  'Woodlands & Forests',
  'Wetlands & Streams',
  'Rocky & Dry Sites',
] as const;
export type EnvironmentFilter = (typeof ENVIRONMENT_FILTER_OPTIONS)[number];

export interface PatternGroup {
  /** Substrings matched anywhere (`%token%`). */
  contains?: readonly string[];
  /** Prefixes matched at the start (`token%`). */
  startsWith?: readonly string[];
  /** Prefixes excluded from an otherwise positive match. */
  excludeStartsWith?: readonly string[];
}

export const SOIL_FILTER_PATTERNS: Record<SoilFilter, PatternGroup> = {
  Loam: { contains: ['loam'] },
  Clay: { contains: ['clay'] },
  Sandy: { contains: ['sand'] },
  'Rocky & Gravelly': { contains: ['rock', 'gravel', 'gritty'] },
  'Humus & Organic': {
    contains: ['humus', 'organic', 'leaf mold', 'rich soil', 'rich,', 'fertile'],
    startsWith: ['rich '],
  },
};

export const WATER_FILTER_PATTERNS: Record<WaterFilter, PatternGroup> = {
  Low: {
    startsWith: ['low', 'very low'],
    excludeStartsWith: ['low to moderate'],
  },
  'Low to moderate': { startsWith: ['low to moderate'] },
  Moderate: {
    startsWith: ['moderate'],
    excludeStartsWith: ['moderate to high'],
  },
  High: { startsWith: ['high', 'moderate to high'] },
};

export const ENVIRONMENT_FILTER_PATTERNS: Record<EnvironmentFilter, PatternGroup> = {
  'Prairies & Meadows': {
    contains: ['prairie', 'meadow', 'grassland', 'savanna', 'field'],
  },
  'Woodlands & Forests': {
    contains: ['wood', 'forest', 'ravine', 'thicket', 'understory', 'bottomland', 'cove'],
  },
  'Wetlands & Streams': {
    contains: [
      'marsh',
      'swamp',
      'bog',
      'wetland',
      'stream',
      'pond',
      'floodplain',
      'seep',
      'lake shore',
      'ditch',
      'riverbank',
    ],
  },
  'Rocky & Dry Sites': {
    contains: [
      'rock',
      'limestone',
      'cliff',
      'ledge',
      'barren',
      'dune',
      'bluff',
      'outcrop',
      'calcareous',
    ],
  },
};

export interface PlantFilterSelection {
  sunlights: SunlightFilter[];
  soilTypes: SoilFilter[];
  waterNeeds: WaterFilter[];
  environments: EnvironmentFilter[];
  favoritesOnly: boolean;
}

export function createEmptyFilterSelection(): PlantFilterSelection {
  return {
    sunlights: [],
    soilTypes: [],
    waterNeeds: [],
    environments: [],
    favoritesOnly: false,
  };
}

export function toggleInList<T extends string>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

export function countActiveFilterSelections(selection: PlantFilterSelection): number {
  return (
    selection.sunlights.length +
    selection.soilTypes.length +
    selection.waterNeeds.length +
    selection.environments.length +
    (selection.favoritesOnly ? 1 : 0)
  );
}

export function isFilterSelectionEmpty(selection: PlantFilterSelection): boolean {
  return countActiveFilterSelections(selection) === 0;
}

/**
 * Maps stored or route-param sunlight values ('Full sun', 'Partial sun', 'Partial shade',
 * 'Full shade', any casing) onto canonical filter categories. 'All' maps to null.
 */
export function normalizeSunlightFilter(value: string | null | undefined): SunlightFilter | null {
  const normalized = (value ?? '').trim().toLowerCase();
  if (normalized === 'full sun') return 'Full sun';
  if (normalized === 'partial sun' || normalized === 'partial shade') return 'Partial shade';
  if (normalized === 'full shade') return 'Full shade';
  return null;
}

export function getSunlightFilterLabel(value: string | null | undefined): string | null {
  const canonical = normalizeSunlightFilter(value);
  if (!canonical) return null;
  return SUNLIGHT_FILTER_OPTIONS.find((opt) => opt.value === canonical)?.label ?? canonical;
}

export function isSoilFilter(value: string): value is SoilFilter {
  return (SOIL_FILTER_OPTIONS as readonly string[]).includes(value);
}

export function isWaterFilter(value: string): value is WaterFilter {
  return (WATER_FILTER_OPTIONS as readonly string[]).includes(value);
}

export function isEnvironmentFilter(value: string): value is EnvironmentFilter {
  return (ENVIRONMENT_FILTER_OPTIONS as readonly string[]).includes(value);
}

/** Splits raw input into trimmed, lowercased non-empty tokens. */
export function getSearchTokens(query: string | null | undefined): string[] {
  const trimmed = (query ?? '').trim().toLowerCase();
  return trimmed.length === 0 ? [] : trimmed.split(/\s+/).filter(Boolean);
}

/** Escapes LIKE wildcards (%, _) and backslashes so user input is matched literally. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Builds a SQL boolean expression for one PatternGroup against a column expression
 * (compared via LOWER(TRIM(...))) and appends bound parameters in order.
 */
export function patternGroupToSql(
  columnExpr: string,
  group: PatternGroup,
  params: (string | number)[]
): string {
  const target = `LOWER(TRIM(COALESCE(${columnExpr}, '')))`;
  const positives: string[] = [];
  for (const token of group.contains ?? []) {
    positives.push(`${target} LIKE ? ESCAPE '\\'`);
    params.push(`%${escapeLikePattern(token)}%`);
  }
  for (const token of group.startsWith ?? []) {
    positives.push(`${target} LIKE ? ESCAPE '\\'`);
    params.push(`${escapeLikePattern(token)}%`);
  }
  const negatives: string[] = [];
  for (const token of group.excludeStartsWith ?? []) {
    negatives.push(`${target} NOT LIKE ? ESCAPE '\\'`);
    params.push(`${escapeLikePattern(token)}%`);
  }
  if (positives.length === 0) return '1 = 1';
  const posExpr = positives.length > 1 ? `(${positives.join(' OR ')})` : positives[0];
  return negatives.length > 0 ? `(${posExpr} AND ${negatives.join(' AND ')})` : `(${posExpr})`;
}

export function matchesPatternGroup(
  value: string | null | undefined,
  group: PatternGroup
): boolean {
  const s = (value ?? '').trim().toLowerCase();
  if (!s) return false;
  const positive =
    (group.contains ?? []).some((token) => s.includes(token)) ||
    (group.startsWith ?? []).some((token) => s.startsWith(token));
  if (!positive) return false;
  return (group.excludeStartsWith ?? []).every((token) => !s.startsWith(token));
}

export function classifyWaterRequirement(water: string | null | undefined): WaterFilter | null {
  for (const option of WATER_FILTER_OPTIONS) {
    if (matchesPatternGroup(water, WATER_FILTER_PATTERNS[option])) return option;
  }
  return null;
}

export function getMatchingSoilTypes(soil: string | null | undefined): SoilFilter[] {
  return SOIL_FILTER_OPTIONS.filter((option) =>
    matchesPatternGroup(soil, SOIL_FILTER_PATTERNS[option])
  );
}

export function getMatchingEnvironments(
  habitat: string | null | undefined
): EnvironmentFilter[] {
  return ENVIRONMENT_FILTER_OPTIONS.filter((option) =>
    matchesPatternGroup(habitat, ENVIRONMENT_FILTER_PATTERNS[option])
  );
}

export interface SearchablePlantText {
  commonName: string;
  scientificName: string;
}

/**
 * Instant local search predicate over common and scientific names.
 * Every token must appear in either the common name or scientific name of the plant.
 */
export function matchesPlantSearch(plant: SearchablePlantText, query: string): boolean {
  const tokens = getSearchTokens(query);
  if (tokens.length === 0) return true;
  const common = plant.commonName.toLowerCase();
  const scientific = plant.scientificName.toLowerCase();
  return tokens.every((token) => common.includes(token) || scientific.includes(token));
}

export interface FilterablePlantTraits {
  sunlight?: string | null;
  soil?: string | null;
  water?: string | null;
  habitat?: string | null;
  isFavorite?: boolean;
}

/**
 * Pure in-memory counterpart to `listPlantsLocal` filters:
 * OR within each category, AND across categories.
 */
export function matchesPlantFilterSelection(
  plant: FilterablePlantTraits,
  selection: PlantFilterSelection,
  options: { includeFavoriteFlag?: boolean } = {}
): boolean {
  if (options.includeFavoriteFlag !== false && selection.favoritesOnly && !plant.isFavorite) {
    return false;
  }
  if (selection.sunlights.length > 0) {
    const canonical = normalizeSunlightFilter(plant.sunlight);
    if (!canonical || !selection.sunlights.includes(canonical)) return false;
  }
  if (selection.soilTypes.length > 0) {
    const ok = selection.soilTypes.some((soil) =>
      matchesPatternGroup(plant.soil, SOIL_FILTER_PATTERNS[soil])
    );
    if (!ok) return false;
  }
  if (selection.waterNeeds.length > 0) {
    const waterClass = classifyWaterRequirement(plant.water);
    if (!waterClass || !selection.waterNeeds.includes(waterClass)) return false;
  }
  if (selection.environments.length > 0) {
    const ok = selection.environments.some((env) =>
      matchesPatternGroup(plant.habitat, ENVIRONMENT_FILTER_PATTERNS[env])
    );
    if (!ok) return false;
  }
  return true;
}
