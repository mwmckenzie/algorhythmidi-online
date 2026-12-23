/**
 * The tags a bundled song may carry (milestone 12, spec rules 5 and 6): exactly one difficulty,
 * then genres and a country or tradition.
 */
export const BUNDLED_TAGS = {
  difficulty: [
    'beginner',
    'late beginner',
    'early intermediate',
    'intermediate',
    'late intermediate',
    'advanced',
  ],
  genre: [
    'baroque',
    'classical',
    'romantic',
    'impressionist',
    'ragtime',
    'jazz',
    'folk',
    'celtic',
    'polish',
    'hungarian',
    'spanish',
    'swedish',
  ],
} as const
