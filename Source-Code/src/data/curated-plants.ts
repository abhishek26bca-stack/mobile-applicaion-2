import type { Plant } from '@/types';
import curatedJson from './curated-plants.json';

export interface CuratedPlantRecord {
  id: string;
  slug: string;
  commonName: string;
  scientificName: string;
  family: string;
  description: string;
  nativeRegion: string;
  habitat: string;
  bloomSeason: string;
  sunlight: 'Full sun' | 'Partial sun' | 'Full shade';
  soil: string;
  water: string;
  growingConditions: string;
  imageUrl: string | null;
  featured: boolean;
}

export const CURATED_PLANTS: CuratedPlantRecord[] = curatedJson as CuratedPlantRecord[];

export const CURATED_CATALOG_TIMESTAMP = '2026-01-01T00:00:00.000Z';

export const FEATURED_CURATED_PLANT_IDS: readonly string[] = CURATED_PLANTS.filter(
  (item) => item.featured
).map((item) => item.id);

export function toCuratedPlant(record: CuratedPlantRecord): Plant {
  return {
    id: record.id,
    commonName: record.commonName,
    scientificName: record.scientificName,
    family: record.family,
    description: record.description,
    nativeRegion: record.nativeRegion,
    habitat: record.habitat,
    bloomSeason: record.bloomSeason,
    imageUrl: record.imageUrl,
    sunlight: record.sunlight,
    soil: record.soil,
    water: record.water,
    growingConditions: record.growingConditions,
    isPublished: true,
    createdAt: CURATED_CATALOG_TIMESTAMP,
    updatedAt: CURATED_CATALOG_TIMESTAMP,
    deletedAt: null,
  };
}
