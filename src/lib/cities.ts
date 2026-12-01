import { haversineKm } from './geo'

export type RegionGroup = 'all' | 'saved' | 'sacred' | 'mena' | 'asia' | 'africa' | 'europe' | 'americas'

export type Place = {
  id: string
  name: string
  arabic?: string
  region: string
  group?: Exclude<RegionGroup, 'all' | 'saved'>
  lat: number
  lng: number
  timeZone: string | null
}

export const REGION_TABS: { id: RegionGroup; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'saved', label: 'Saved' },
  { id: 'sacred', label: 'Sacred & Historic' },
  { id: 'mena', label: 'Middle East' },
  { id: 'asia', label: 'Asia & Pacific' },
  { id: 'africa', label: 'Africa' },
  { id: 'europe', label: 'Europe & Polar' },
  { id: 'americas', label: 'Americas' },
]

export const CITIES: Place[] = [
  // Sacred & Historic Centers
  { id: 'makkah', name: 'Makkah', arabic: 'مكة المكرمة', region: 'Saudi Arabia', group: 'sacred', lat: 21.4225, lng: 39.8262, timeZone: 'Asia/Riyadh' },
  { id: 'madinah', name: 'Madinah', arabic: 'المدينة المنورة', region: 'Saudi Arabia', group: 'sacred', lat: 24.4672, lng: 39.6111, timeZone: 'Asia/Riyadh' },
  { id: 'jerusalem', name: 'Al-Quds · Jerusalem', arabic: 'القدس', region: 'Palestine', group: 'sacred', lat: 31.778, lng: 35.2354, timeZone: 'Asia/Jerusalem' },
  { id: 'cairo', name: 'Cairo', arabic: 'القاهرة', region: 'Egypt', group: 'sacred', lat: 30.0444, lng: 31.2357, timeZone: 'Africa/Cairo' },
  { id: 'istanbul', name: 'Istanbul', arabic: 'إسطنبول', region: 'Türkiye', group: 'sacred', lat: 41.0082, lng: 28.9784, timeZone: 'Europe/Istanbul' },
  { id: 'damascus', name: 'Damascus', arabic: 'دمشق', region: 'Syria', group: 'sacred', lat: 33.5138, lng: 36.2765, timeZone: 'Asia/Damascus' },
  { id: 'baghdad', name: 'Baghdad', arabic: 'بغداد', region: 'Iraq', group: 'sacred', lat: 33.3152, lng: 44.3661, timeZone: 'Asia/Baghdad' },
  { id: 'cordoba', name: 'Córdoba', arabic: 'قرطبة', region: 'Spain', group: 'sacred', lat: 37.8882, lng: -4.7794, timeZone: 'Europe/Madrid' },
  { id: 'fez', name: 'Fez', arabic: 'فاس', region: 'Morocco', group: 'sacred', lat: 34.0181, lng: -5.0078, timeZone: 'Africa/Casablanca' },
  { id: 'samarkand', name: 'Samarkand', arabic: 'سمرقند', region: 'Uzbekistan', group: 'sacred', lat: 39.6542, lng: 66.9597, timeZone: 'Asia/Samarkand' },

  // Middle East
  { id: 'riyadh', name: 'Riyadh', arabic: 'الرياض', region: 'Saudi Arabia', group: 'mena', lat: 24.7136, lng: 46.6753, timeZone: 'Asia/Riyadh' },
  { id: 'dubai', name: 'Dubai', arabic: 'دبي', region: 'United Arab Emirates', group: 'mena', lat: 25.2048, lng: 55.2708, timeZone: 'Asia/Dubai' },
  { id: 'abudhabi', name: 'Abu Dhabi', arabic: 'أبو ظبي', region: 'United Arab Emirates', group: 'mena', lat: 24.4539, lng: 54.3773, timeZone: 'Asia/Dubai' },
  { id: 'doha', name: 'Doha', arabic: 'الدوحة', region: 'Qatar', group: 'mena', lat: 25.2854, lng: 51.531, timeZone: 'Asia/Qatar' },
  { id: 'kuwait', name: 'Kuwait City', arabic: 'الكويت', region: 'Kuwait', group: 'mena', lat: 29.3759, lng: 47.9774, timeZone: 'Asia/Kuwait' },
  { id: 'muscat', name: 'Muscat', arabic: 'مسقط', region: 'Oman', group: 'mena', lat: 23.588, lng: 58.3829, timeZone: 'Asia/Muscat' },
  { id: 'amman', name: 'Amman', arabic: 'عمّان', region: 'Jordan', group: 'mena', lat: 31.9454, lng: 35.9284, timeZone: 'Asia/Amman' },
  { id: 'beirut', name: 'Beirut', arabic: 'بيروت', region: 'Lebanon', group: 'mena', lat: 33.8938, lng: 35.5018, timeZone: 'Asia/Beirut' },
  { id: 'sanaa', name: "Sana'a", arabic: 'صنعاء', region: 'Yemen', group: 'mena', lat: 15.3694, lng: 44.191, timeZone: 'Asia/Aden' },
  { id: 'tehran', name: 'Tehran', arabic: 'طهران', region: 'Iran', group: 'mena', lat: 35.6892, lng: 51.389, timeZone: 'Asia/Tehran' },
  { id: 'baku', name: 'Baku', region: 'Azerbaijan', group: 'mena', lat: 40.4093, lng: 49.8671, timeZone: 'Asia/Baku' },

  // Asia & Pacific
  { id: 'karachi', name: 'Karachi', arabic: 'كراتشي', region: 'Pakistan', group: 'asia', lat: 24.8607, lng: 67.0011, timeZone: 'Asia/Karachi' },
  { id: 'lahore', name: 'Lahore', arabic: 'لاهور', region: 'Pakistan', group: 'asia', lat: 31.5204, lng: 74.3587, timeZone: 'Asia/Karachi' },
  { id: 'islamabad', name: 'Islamabad', region: 'Pakistan', group: 'asia', lat: 33.6844, lng: 73.0479, timeZone: 'Asia/Karachi' },
  { id: 'delhi', name: 'Delhi', region: 'India', group: 'asia', lat: 28.6139, lng: 77.209, timeZone: 'Asia/Kolkata' },
  { id: 'hyderabad', name: 'Hyderabad', region: 'India', group: 'asia', lat: 17.385, lng: 78.4867, timeZone: 'Asia/Kolkata' },
  { id: 'mumbai', name: 'Mumbai', region: 'India', group: 'asia', lat: 19.076, lng: 72.8777, timeZone: 'Asia/Kolkata' },
  { id: 'dhaka', name: 'Dhaka', region: 'Bangladesh', group: 'asia', lat: 23.8103, lng: 90.4125, timeZone: 'Asia/Dhaka' },
  { id: 'jakarta', name: 'Jakarta', region: 'Indonesia', group: 'asia', lat: -6.2088, lng: 106.8456, timeZone: 'Asia/Jakarta' },
  { id: 'kualalumpur', name: 'Kuala Lumpur', region: 'Malaysia', group: 'asia', lat: 3.139, lng: 101.6869, timeZone: 'Asia/Kuala_Lumpur' },
  { id: 'singapore', name: 'Singapore', region: 'Singapore', group: 'asia', lat: 1.3521, lng: 103.8198, timeZone: 'Asia/Singapore' },
  { id: 'brunei', name: 'Bandar Seri Begawan', region: 'Brunei', group: 'asia', lat: 4.9031, lng: 114.9398, timeZone: 'Asia/Brunei' },
  { id: 'tashkent', name: 'Tashkent', region: 'Uzbekistan', group: 'asia', lat: 41.2995, lng: 69.2401, timeZone: 'Asia/Tashkent' },
  { id: 'almaty', name: 'Almaty', region: 'Kazakhstan', group: 'asia', lat: 43.222, lng: 76.8512, timeZone: 'Asia/Almaty' },
  { id: 'tokyo', name: 'Tokyo', region: 'Japan', group: 'asia', lat: 35.6762, lng: 139.6503, timeZone: 'Asia/Tokyo' },
  { id: 'seoul', name: 'Seoul', region: 'South Korea', group: 'asia', lat: 37.5665, lng: 126.978, timeZone: 'Asia/Seoul' },
  { id: 'sydney', name: 'Sydney', region: 'Australia', group: 'asia', lat: -33.8688, lng: 151.2093, timeZone: 'Australia/Sydney' },
  { id: 'auckland', name: 'Auckland', region: 'New Zealand', group: 'asia', lat: -36.8485, lng: 174.7633, timeZone: 'Pacific/Auckland' },

  // Africa
  { id: 'casablanca', name: 'Casablanca', arabic: 'الدار البيضاء', region: 'Morocco', group: 'africa', lat: 33.5731, lng: -7.5898, timeZone: 'Africa/Casablanca' },
  { id: 'algiers', name: 'Algiers', arabic: 'الجزائر', region: 'Algeria', group: 'africa', lat: 36.7538, lng: 3.0588, timeZone: 'Africa/Algiers' },
  { id: 'tunis', name: 'Tunis', arabic: 'تونس', region: 'Tunisia', group: 'africa', lat: 36.8065, lng: 10.1815, timeZone: 'Africa/Tunis' },
  { id: 'khartoum', name: 'Khartoum', arabic: 'الخرطوم', region: 'Sudan', group: 'africa', lat: 15.5007, lng: 32.5599, timeZone: 'Africa/Khartoum' },
  { id: 'lagos', name: 'Lagos', region: 'Nigeria', group: 'africa', lat: 6.5244, lng: 3.3792, timeZone: 'Africa/Lagos' },
  { id: 'kano', name: 'Kano', region: 'Nigeria', group: 'africa', lat: 12.0022, lng: 8.592, timeZone: 'Africa/Lagos' },
  { id: 'dakar', name: 'Dakar', region: 'Senegal', group: 'africa', lat: 14.7167, lng: -17.4677, timeZone: 'Africa/Dakar' },
  { id: 'timbuktu', name: 'Timbuktu', arabic: 'تمبكتو', region: 'Mali', group: 'africa', lat: 16.7666, lng: -3.0026, timeZone: 'Africa/Bamako' },
  { id: 'nairobi', name: 'Nairobi', region: 'Kenya', group: 'africa', lat: -1.2921, lng: 36.8219, timeZone: 'Africa/Nairobi' },
  { id: 'zanzibar', name: 'Zanzibar', region: 'Tanzania', group: 'africa', lat: -6.1659, lng: 39.2026, timeZone: 'Africa/Dar_es_Salaam' },
  { id: 'capetown', name: 'Cape Town', region: 'South Africa', group: 'africa', lat: -33.9249, lng: 18.4241, timeZone: 'Africa/Johannesburg' },

  // Europe & High-Latitude
  { id: 'sarajevo', name: 'Sarajevo', region: 'Bosnia & Herzegovina', group: 'europe', lat: 43.8563, lng: 18.4131, timeZone: 'Europe/Sarajevo' },
  { id: 'london', name: 'London', region: 'United Kingdom', group: 'europe', lat: 51.5074, lng: -0.1278, timeZone: 'Europe/London' },
  { id: 'paris', name: 'Paris', region: 'France', group: 'europe', lat: 48.8566, lng: 2.3522, timeZone: 'Europe/Paris' },
  { id: 'berlin', name: 'Berlin', region: 'Germany', group: 'europe', lat: 52.52, lng: 13.405, timeZone: 'Europe/Berlin' },
  { id: 'moscow', name: 'Moscow', region: 'Russia', group: 'europe', lat: 55.7558, lng: 37.6173, timeZone: 'Europe/Moscow' },
  { id: 'kazan', name: 'Kazan', region: 'Tatarstan, Russia', group: 'europe', lat: 55.7961, lng: 49.1064, timeZone: 'Europe/Moscow' },
  { id: 'oslo', name: 'Oslo', region: 'Norway', group: 'europe', lat: 59.9139, lng: 10.7522, timeZone: 'Europe/Oslo' },
  { id: 'reykjavik', name: 'Reykjavík', region: 'Iceland · 64°N', group: 'europe', lat: 64.1466, lng: -21.9426, timeZone: 'Atlantic/Reykjavik' },
  { id: 'tromso', name: 'Tromsø', region: 'Arctic Norway · 69.6°N', group: 'europe', lat: 69.6492, lng: 18.9553, timeZone: 'Europe/Oslo' },

  // Americas
  { id: 'newyork', name: 'New York', region: 'United States', group: 'americas', lat: 40.7128, lng: -74.006, timeZone: 'America/New_York' },
  { id: 'dearborn', name: 'Dearborn', region: 'Michigan, USA', group: 'americas', lat: 42.3223, lng: -83.1763, timeZone: 'America/Detroit' },
  { id: 'chicago', name: 'Chicago', region: 'United States', group: 'americas', lat: 41.8781, lng: -87.6298, timeZone: 'America/Chicago' },
  { id: 'houston', name: 'Houston', region: 'United States', group: 'americas', lat: 29.7604, lng: -95.3698, timeZone: 'America/Chicago' },
  { id: 'losangeles', name: 'Los Angeles', region: 'United States', group: 'americas', lat: 34.0522, lng: -118.2437, timeZone: 'America/Los_Angeles' },
  { id: 'toronto', name: 'Toronto', region: 'Canada', group: 'americas', lat: 43.6532, lng: -79.3832, timeZone: 'America/Toronto' },
  { id: 'mexicocity', name: 'Mexico City', region: 'Mexico', group: 'americas', lat: 19.4326, lng: -99.1332, timeZone: 'America/Mexico_City' },
  { id: 'saopaulo', name: 'São Paulo', region: 'Brazil', group: 'americas', lat: -23.5558, lng: -46.6396, timeZone: 'America/Sao_Paulo' },
  { id: 'buenosaires', name: 'Buenos Aires', region: 'Argentina', group: 'americas', lat: -34.6037, lng: -58.3816, timeZone: 'America/Argentina/Buenos_Aires' },
]

export function nearestCity(lat: number, lng: number, withinKm = 260) {
  let best: Place | null = null
  let bestKm = withinKm
  for (const city of CITIES) {
    const km = haversineKm(lat, lng, city.lat, city.lng)
    if (km < bestKm) {
      best = city
      bestKm = km
    }
  }
  return best
}
