export type PrayerCity = {
  id: string;
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  /** Meters above mean sea level, used for horizon-dip sunset/sunrise correction. */
  elevation?: number;
  timeZone: string;
};

/** An offline list used when location access is unavailable or the user prefers a city. */
export const PRAYER_CITIES: readonly PrayerCity[] = [
  { id: 'abu-dhabi', name: 'Abu Dhabi', country: 'UAE', latitude: 24.4539, longitude: 54.3773, elevation: 27, timeZone: 'Asia/Dubai' },
  { id: 'abuja', name: 'Abuja', country: 'Nigeria', latitude: 9.0765, longitude: 7.3986, elevation: 480, timeZone: 'Africa/Lagos' },
  { id: 'amsterdam', name: 'Amsterdam', country: 'Netherlands', latitude: 52.3676, longitude: 4.9041, elevation: 2, timeZone: 'Europe/Amsterdam' },
  { id: 'ankara', name: 'Ankara', country: 'Türkiye', latitude: 39.9334, longitude: 32.8597, elevation: 938, timeZone: 'Europe/Istanbul' },
  { id: 'athens', name: 'Athens', country: 'Greece', latitude: 37.9838, longitude: 23.7275, elevation: 170, timeZone: 'Europe/Athens' },
  { id: 'baghdad', name: 'Baghdad', country: 'Iraq', latitude: 33.3152, longitude: 44.3661, elevation: 34, timeZone: 'Asia/Baghdad' },
  { id: 'baku', name: 'Baku', country: 'Azerbaijan', latitude: 40.4093, longitude: 49.8671, elevation: 28, timeZone: 'Asia/Baku' },
  { id: 'beirut', name: 'Beirut', country: 'Lebanon', latitude: 33.8938, longitude: 35.5018, elevation: 90, timeZone: 'Asia/Beirut' },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', latitude: 30.0444, longitude: 31.2357, elevation: 23, timeZone: 'Africa/Cairo' },
  { id: 'casablanca', name: 'Casablanca', country: 'Morocco', latitude: 33.5731, longitude: -7.5898, elevation: 50, timeZone: 'Africa/Casablanca' },
  { id: 'chicago', name: 'Chicago', country: 'USA', latitude: 41.8781, longitude: -87.6298, elevation: 182, timeZone: 'America/Chicago' },
  { id: 'dhaka', name: 'Dhaka', country: 'Bangladesh', latitude: 23.8103, longitude: 90.4125, elevation: 8, timeZone: 'Asia/Dhaka' },
  { id: 'doha', name: 'Doha', country: 'Qatar', latitude: 25.2854, longitude: 51.531, elevation: 10, timeZone: 'Asia/Qatar' },
  { id: 'istanbul', name: 'Istanbul', country: 'Türkiye', latitude: 41.0082, longitude: 28.9784, elevation: 40, timeZone: 'Europe/Istanbul' },
  { id: 'jakarta', name: 'Jakarta', country: 'Indonesia', latitude: -6.2088, longitude: 106.8456, elevation: 8, timeZone: 'Asia/Jakarta' },
  { id: 'jerusalem', name: 'Jerusalem', country: 'Palestine', latitude: 31.7683, longitude: 35.2137, elevation: 754, timeZone: 'Asia/Jerusalem' },
  { id: 'kano', name: 'Kano', country: 'Nigeria', latitude: 12.0022, longitude: 8.592, elevation: 488, timeZone: 'Africa/Lagos' },
  { id: 'karachi', name: 'Karachi', country: 'Pakistan', latitude: 24.8607, longitude: 67.0011, elevation: 10, timeZone: 'Asia/Karachi' },
  { id: 'kuala-lumpur', name: 'Kuala Lumpur', country: 'Malaysia', latitude: 3.139, longitude: 101.6869, elevation: 66, timeZone: 'Asia/Kuala_Lumpur' },
  { id: 'kuwait-city', name: 'Kuwait City', country: 'Kuwait', latitude: 29.3759, longitude: 47.9774, elevation: 20, timeZone: 'Asia/Kuwait' },
  { id: 'lagos', name: 'Lagos', country: 'Nigeria', latitude: 6.5244, longitude: 3.3792, elevation: 41, timeZone: 'Africa/Lagos' },
  { id: 'london', name: 'London', country: 'UK', latitude: 51.5072, longitude: -0.1276, elevation: 11, timeZone: 'Europe/London' },
  { id: 'los-angeles', name: 'Los Angeles', country: 'USA', latitude: 34.0522, longitude: -118.2437, elevation: 93, timeZone: 'America/Los_Angeles' },
  { id: 'madrid', name: 'Madrid', country: 'Spain', latitude: 40.4168, longitude: -3.7038, elevation: 657, timeZone: 'Europe/Madrid' },
  { id: 'manila', name: 'Manila', country: 'Philippines', latitude: 14.5995, longitude: 120.9842, elevation: 16, timeZone: 'Asia/Manila' },
  { id: 'mecca', name: 'Mecca', country: 'Saudi Arabia', latitude: 21.3891, longitude: 39.8579, elevation: 277, timeZone: 'Asia/Riyadh' },
  { id: 'medina', name: 'Medina', country: 'Saudi Arabia', latitude: 24.5247, longitude: 39.5692, elevation: 608, timeZone: 'Asia/Riyadh' },
  { id: 'melbourne', name: 'Melbourne', country: 'Australia', latitude: -37.8136, longitude: 144.9631, elevation: 31, timeZone: 'Australia/Melbourne' },
  { id: 'mexico-city', name: 'Mexico City', country: 'Mexico', latitude: 19.4326, longitude: -99.1332, elevation: 2240, timeZone: 'America/Mexico_City' },
  { id: 'moscow', name: 'Moscow', country: 'Russia', latitude: 55.7558, longitude: 37.6173, elevation: 156, timeZone: 'Europe/Moscow' },
  { id: 'nairobi', name: 'Nairobi', country: 'Kenya', latitude: -1.2921, longitude: 36.8219, elevation: 1795, timeZone: 'Africa/Nairobi' },
  { id: 'new-york', name: 'New York', country: 'USA', latitude: 40.7128, longitude: -74.006, elevation: 10, timeZone: 'America/New_York' },
  { id: 'paris', name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522, elevation: 35, timeZone: 'Europe/Paris' },
  { id: 'riyadh', name: 'Riyadh', country: 'Saudi Arabia', latitude: 24.7136, longitude: 46.6753, elevation: 612, timeZone: 'Asia/Riyadh' },
  { id: 'rome', name: 'Rome', country: 'Italy', latitude: 41.9028, longitude: 12.4964, elevation: 21, timeZone: 'Europe/Rome' },
  { id: 'san-francisco', name: 'San Francisco', country: 'USA', latitude: 37.7749, longitude: -122.4194, elevation: 16, timeZone: 'America/Los_Angeles' },
  { id: 'sao-paulo', name: 'São Paulo', country: 'Brazil', latitude: -23.5505, longitude: -46.6333, elevation: 760, timeZone: 'America/Sao_Paulo' },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', latitude: 1.3521, longitude: 103.8198, elevation: 15, timeZone: 'Asia/Singapore' },
  { id: 'sydney', name: 'Sydney', country: 'Australia', latitude: -33.8688, longitude: 151.2093, elevation: 19, timeZone: 'Australia/Sydney' },
  { id: 'tehran', name: 'Tehran', country: 'Iran', latitude: 35.6892, longitude: 51.389, elevation: 1189, timeZone: 'Asia/Tehran' },
  { id: 'toronto', name: 'Toronto', country: 'Canada', latitude: 43.6532, longitude: -79.3832, elevation: 76, timeZone: 'America/Toronto' },
  { id: 'tunis', name: 'Tunis', country: 'Tunisia', latitude: 36.8065, longitude: 10.1815, elevation: 4, timeZone: 'Africa/Tunis' },
];

export const DEFAULT_CITY_ID = 'london';
export const cityById = (id: string): PrayerCity =>
  PRAYER_CITIES.find((city) => city.id === id) ?? PRAYER_CITIES.find((city) => city.id === DEFAULT_CITY_ID)!;

/** A city in the given IANA time zone, used when the device location is unavailable. */
export const cityForTimeZone = (timeZone: string): PrayerCity | undefined =>
  PRAYER_CITIES.find((city) => city.timeZone === timeZone);
