/**
 * Quran lessons share lesson_progress with the older lessons, so their ids are stored with this
 * prefix. It must match the table's check, `^[a-z0-9_.-]{1,64}$`: a colon would make every save
 * fail with a check violation (a 400 "invalid_data"), which is what "quran:" did.
 */
export const QURAN_LESSON_PREFIX = 'quran.';
