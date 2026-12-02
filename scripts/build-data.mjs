// Builds the compact world datasets used by Noble Globe from the Noble Salah app assets.
//
//   node scripts/build-data.mjs [path/to/noble-salah]
//
// Outputs (committed, so the globe does not depend on the sibling repo at runtime):
//   public/data/world-cities.json   ~37k cities with population and an IANA time zone
//   public/data/ayat.json           365 ayat (Arabic + Sahih International) for the daily verse
//   public/data/asma.json           The 99 Names
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const salah = path.resolve(process.argv[2] ?? path.join(root, '..', 'noble-salah'))
const assets = path.join(salah, 'assets')
const out = path.join(root, 'public', 'data')
fs.mkdirSync(out, { recursive: true })

/** Countries that live in a single civil time zone. */
const SINGLE = {
  Afghanistan: 'Asia/Kabul', Albania: 'Europe/Tirane', Algeria: 'Africa/Algiers', Andorra: 'Europe/Andorra',
  Angola: 'Africa/Luanda', 'Antigua and Barbuda': 'America/Antigua', Argentina: 'America/Argentina/Buenos_Aires',
  Armenia: 'Asia/Yerevan', Aruba: 'America/Aruba', Austria: 'Europe/Vienna', Azerbaijan: 'Asia/Baku',
  Bahamas: 'America/Nassau', Bahrain: 'Asia/Bahrain', Bangladesh: 'Asia/Dhaka', Barbados: 'America/Barbados',
  Belarus: 'Europe/Minsk', Belgium: 'Europe/Brussels', Belize: 'America/Belize', Benin: 'Africa/Porto-Novo',
  Bhutan: 'Asia/Thimphu', Bolivia: 'America/La_Paz', 'Bosnia and Herzegovina': 'Europe/Sarajevo',
  Botswana: 'Africa/Gaborone', Brunei: 'Asia/Brunei', Bulgaria: 'Europe/Sofia', 'Burkina Faso': 'Africa/Ouagadougou',
  Burundi: 'Africa/Bujumbura', 'Cabo Verde': 'Atlantic/Cape_Verde', Cambodia: 'Asia/Phnom_Penh',
  Cameroon: 'Africa/Douala', 'Cayman Islands': 'America/Cayman', 'Central African Republic': 'Africa/Bangui',
  Chad: 'Africa/Ndjamena', China: 'Asia/Shanghai', Colombia: 'America/Bogota', Comoros: 'Indian/Comoro',
  'Costa Rica': 'America/Costa_Rica', Croatia: 'Europe/Zagreb', Cuba: 'America/Havana', Curacao: 'America/Curacao',
  Cyprus: 'Asia/Nicosia', Czechia: 'Europe/Prague', Denmark: 'Europe/Copenhagen', Djibouti: 'Africa/Djibouti',
  Dominica: 'America/Dominica', 'Dominican Republic': 'America/Santo_Domingo', Egypt: 'Africa/Cairo',
  'El Salvador': 'America/El_Salvador', 'Equatorial Guinea': 'Africa/Malabo', Eritrea: 'Africa/Asmara',
  Estonia: 'Europe/Tallinn', Eswatini: 'Africa/Mbabane', Ethiopia: 'Africa/Addis_Ababa', Fiji: 'Pacific/Fiji',
  Finland: 'Europe/Helsinki', France: 'Europe/Paris', 'French Guiana': 'America/Cayenne', Gabon: 'Africa/Libreville',
  Gambia: 'Africa/Banjul', Georgia: 'Asia/Tbilisi', Germany: 'Europe/Berlin', Ghana: 'Africa/Accra',
  Gibraltar: 'Europe/Gibraltar', Greece: 'Europe/Athens', Guadeloupe: 'America/Guadeloupe', Guam: 'Pacific/Guam',
  Guatemala: 'America/Guatemala', Guernsey: 'Europe/Guernsey', Guinea: 'Africa/Conakry', 'Guinea-Bissau': 'Africa/Bissau',
  Guyana: 'America/Guyana', Haiti: 'America/Port-au-Prince', Honduras: 'America/Tegucigalpa', 'Hong Kong': 'Asia/Hong_Kong',
  Hungary: 'Europe/Budapest', Iceland: 'Atlantic/Reykjavik', India: 'Asia/Kolkata', Iran: 'Asia/Tehran',
  Iraq: 'Asia/Baghdad', Ireland: 'Europe/Dublin', 'Isle of Man': 'Europe/Isle_of_Man', Israel: 'Asia/Jerusalem',
  Italy: 'Europe/Rome', 'Ivory Coast': 'Africa/Abidjan', Jamaica: 'America/Jamaica', Japan: 'Asia/Tokyo',
  Jersey: 'Europe/Jersey', Jordan: 'Asia/Amman', Kenya: 'Africa/Nairobi', Kosovo: 'Europe/Belgrade', Kuwait: 'Asia/Kuwait',
  Kyrgyzstan: 'Asia/Bishkek', Laos: 'Asia/Vientiane', Latvia: 'Europe/Riga', Lebanon: 'Asia/Beirut', Lesotho: 'Africa/Maseru',
  Liberia: 'Africa/Monrovia', Libya: 'Africa/Tripoli', Lithuania: 'Europe/Vilnius', Luxembourg: 'Europe/Luxembourg',
  Macao: 'Asia/Macau', Madagascar: 'Indian/Antananarivo', Malawi: 'Africa/Blantyre', Malaysia: 'Asia/Kuala_Lumpur',
  Maldives: 'Indian/Maldives', Mali: 'Africa/Bamako', Malta: 'Europe/Malta', 'Marshall Islands': 'Pacific/Majuro',
  Martinique: 'America/Martinique', Mauritania: 'Africa/Nouakchott', Mauritius: 'Indian/Mauritius', Mayotte: 'Indian/Mayotte',
  Moldova: 'Europe/Chisinau', Monaco: 'Europe/Monaco', Montenegro: 'Europe/Podgorica', Morocco: 'Africa/Casablanca',
  Mozambique: 'Africa/Maputo', Myanmar: 'Asia/Yangon', Namibia: 'Africa/Windhoek', Nepal: 'Asia/Kathmandu',
  'New Caledonia': 'Pacific/Noumea', 'New Zealand': 'Pacific/Auckland', Nicaragua: 'America/Managua', Niger: 'Africa/Niamey',
  Nigeria: 'Africa/Lagos', 'North Korea': 'Asia/Pyongyang', 'North Macedonia': 'Europe/Skopje',
  'Northern Mariana Islands': 'Pacific/Saipan', Norway: 'Europe/Oslo', Oman: 'Asia/Muscat', Pakistan: 'Asia/Karachi',
  'Palestinian Territory': 'Asia/Gaza', Panama: 'America/Panama', 'Papua New Guinea': 'Pacific/Port_Moresby',
  Paraguay: 'America/Asuncion', Peru: 'America/Lima', Philippines: 'Asia/Manila', Poland: 'Europe/Warsaw',
  'Puerto Rico': 'America/Puerto_Rico', Qatar: 'Asia/Qatar', 'Republic of the Congo': 'Africa/Brazzaville',
  Reunion: 'Indian/Reunion', Romania: 'Europe/Bucharest', Rwanda: 'Africa/Kigali', 'Saint Lucia': 'America/St_Lucia',
  'Saint Vincent and the Grenadines': 'America/St_Vincent', Samoa: 'Pacific/Apia', 'Sao Tome and Principe': 'Africa/Sao_Tome',
  'Saudi Arabia': 'Asia/Riyadh', Senegal: 'Africa/Dakar', Serbia: 'Europe/Belgrade', Seychelles: 'Indian/Mahe',
  'Sierra Leone': 'Africa/Freetown', Singapore: 'Asia/Singapore', Slovakia: 'Europe/Bratislava', Slovenia: 'Europe/Ljubljana',
  'Solomon Islands': 'Pacific/Guadalcanal', Somalia: 'Africa/Mogadishu', 'South Africa': 'Africa/Johannesburg',
  'South Korea': 'Asia/Seoul', 'South Sudan': 'Africa/Juba', 'Sri Lanka': 'Asia/Colombo', Sudan: 'Africa/Khartoum',
  Suriname: 'America/Paramaribo', Sweden: 'Europe/Stockholm', Switzerland: 'Europe/Zurich', Syria: 'Asia/Damascus',
  Taiwan: 'Asia/Taipei', Tajikistan: 'Asia/Dushanbe', Tanzania: 'Africa/Dar_es_Salaam', Thailand: 'Asia/Bangkok',
  'The Netherlands': 'Europe/Amsterdam', 'Timor Leste': 'Asia/Dili', Togo: 'Africa/Lome', Tonga: 'Pacific/Tongatapu',
  'Trinidad and Tobago': 'America/Port_of_Spain', Tunisia: 'Africa/Tunis', Turkey: 'Europe/Istanbul',
  Turkmenistan: 'Asia/Ashgabat', 'Turks and Caicos Islands': 'America/Grand_Turk', 'U.S. Virgin Islands': 'America/St_Thomas',
  Uganda: 'Africa/Kampala', Ukraine: 'Europe/Kyiv', 'United Arab Emirates': 'Asia/Dubai', 'United Kingdom': 'Europe/London',
  Uruguay: 'America/Montevideo', Uzbekistan: 'Asia/Tashkent', Vanuatu: 'Pacific/Efate', Venezuela: 'America/Caracas',
  Vietnam: 'Asia/Ho_Chi_Minh', 'Western Sahara': 'Africa/El_Aaiun', Yemen: 'Asia/Aden', Zambia: 'Africa/Lusaka',
  Zimbabwe: 'Africa/Harare',
}

/** Multi-zone countries: each city takes the zone of its nearest anchor. */
const ANCHORS = {
  'United States': [
    [40.71, -74.0, 'America/New_York'], [42.33, -83.05, 'America/Detroit'], [33.75, -84.39, 'America/New_York'],
    [25.77, -80.19, 'America/New_York'], [30.44, -84.28, 'America/New_York'], [35.96, -83.92, 'America/New_York'],
    [39.77, -86.16, 'America/Indiana/Indianapolis'], [38.25, -85.76, 'America/Kentucky/Louisville'],
    [41.88, -87.63, 'America/Chicago'], [30.42, -87.22, 'America/Chicago'], [36.16, -86.78, 'America/Chicago'],
    [32.78, -96.8, 'America/Chicago'], [29.76, -95.37, 'America/Chicago'], [44.98, -93.27, 'America/Chicago'],
    [46.81, -100.78, 'America/Chicago'], [39.1, -94.58, 'America/Chicago'], [35.47, -97.52, 'America/Chicago'],
    [41.26, -95.94, 'America/Chicago'], [44.08, -103.23, 'America/Denver'], [39.74, -104.99, 'America/Denver'],
    [35.08, -106.65, 'America/Denver'], [31.76, -106.49, 'America/Denver'], [40.76, -111.89, 'America/Denver'],
    [46.59, -112.04, 'America/Denver'], [43.62, -116.2, 'America/Boise'], [33.45, -112.07, 'America/Phoenix'],
    [32.22, -110.97, 'America/Phoenix'], [36.17, -115.14, 'America/Los_Angeles'], [34.05, -118.24, 'America/Los_Angeles'],
    [37.77, -122.42, 'America/Los_Angeles'], [45.52, -122.68, 'America/Los_Angeles'], [47.61, -122.33, 'America/Los_Angeles'],
    [47.66, -117.43, 'America/Los_Angeles'], [61.22, -149.9, 'America/Anchorage'], [64.84, -147.72, 'America/Anchorage'],
    [21.31, -157.86, 'Pacific/Honolulu'], [19.72, -155.08, 'Pacific/Honolulu'],
  ],
  Canada: [
    [43.65, -79.38, 'America/Toronto'], [45.5, -73.57, 'America/Toronto'], [48.38, -89.25, 'America/Toronto'],
    [44.65, -63.57, 'America/Halifax'], [46.09, -64.78, 'America/Moncton'], [47.56, -52.71, 'America/St_Johns'],
    [49.9, -97.14, 'America/Winnipeg'], [50.45, -104.61, 'America/Regina'], [52.13, -106.67, 'America/Regina'],
    [51.05, -114.07, 'America/Edmonton'], [53.55, -113.49, 'America/Edmonton'], [49.28, -123.12, 'America/Vancouver'],
    [48.43, -123.37, 'America/Vancouver'], [60.72, -135.06, 'America/Whitehorse'],
  ],
  Russia: [
    [54.71, 20.51, 'Europe/Kaliningrad'], [55.75, 37.62, 'Europe/Moscow'], [59.94, 30.31, 'Europe/Moscow'],
    [55.79, 49.12, 'Europe/Moscow'], [48.71, 44.51, 'Europe/Volgograd'], [46.35, 48.04, 'Europe/Astrakhan'],
    [51.53, 46.03, 'Europe/Saratov'], [54.31, 48.4, 'Europe/Ulyanovsk'], [53.2, 50.15, 'Europe/Samara'],
    [56.84, 60.6, 'Asia/Yekaterinburg'], [54.73, 55.97, 'Asia/Yekaterinburg'], [58.01, 56.25, 'Asia/Yekaterinburg'],
    [54.99, 73.37, 'Asia/Omsk'], [55.03, 82.92, 'Asia/Novosibirsk'], [53.35, 83.78, 'Asia/Barnaul'],
    [56.5, 84.97, 'Asia/Tomsk'], [53.76, 87.12, 'Asia/Novokuznetsk'], [56.01, 92.85, 'Asia/Krasnoyarsk'],
    [52.29, 104.3, 'Asia/Irkutsk'], [52.03, 113.5, 'Asia/Chita'], [62.03, 129.73, 'Asia/Yakutsk'],
    [43.12, 131.89, 'Asia/Vladivostok'], [48.48, 135.08, 'Asia/Vladivostok'], [46.96, 142.73, 'Asia/Sakhalin'],
    [59.57, 150.8, 'Asia/Magadan'], [53.04, 158.65, 'Asia/Kamchatka'],
  ],
  Brazil: [
    [-23.55, -46.63, 'America/Sao_Paulo'], [-22.91, -43.17, 'America/Sao_Paulo'], [-15.79, -47.88, 'America/Sao_Paulo'],
    [-30.03, -51.23, 'America/Sao_Paulo'], [-12.97, -38.5, 'America/Bahia'], [-8.05, -34.88, 'America/Recife'],
    [-9.67, -35.74, 'America/Maceio'], [-3.72, -38.54, 'America/Fortaleza'], [-1.46, -48.5, 'America/Belem'],
    [-7.19, -48.2, 'America/Araguaina'], [-3.12, -60.02, 'America/Manaus'], [-15.6, -56.1, 'America/Cuiaba'],
    [-20.44, -54.65, 'America/Campo_Grande'], [-8.76, -63.9, 'America/Porto_Velho'], [-9.97, -67.81, 'America/Rio_Branco'],
    [2.82, -60.67, 'America/Boa_Vista'],
  ],
  Australia: [
    [-33.87, 151.21, 'Australia/Sydney'], [-35.28, 149.13, 'Australia/Sydney'], [-37.81, 144.96, 'Australia/Melbourne'],
    [-27.47, 153.03, 'Australia/Brisbane'], [-19.26, 146.82, 'Australia/Brisbane'], [-34.93, 138.6, 'Australia/Adelaide'],
    [-12.46, 130.84, 'Australia/Darwin'], [-23.7, 133.88, 'Australia/Darwin'], [-31.95, 115.86, 'Australia/Perth'],
    [-42.88, 147.33, 'Australia/Hobart'],
  ],
  Mexico: [
    [19.43, -99.13, 'America/Mexico_City'], [20.67, -103.35, 'America/Mexico_City'], [21.16, -86.85, 'America/Cancun'],
    [20.97, -89.62, 'America/Merida'], [25.69, -100.32, 'America/Monterrey'], [28.63, -106.07, 'America/Chihuahua'],
    [31.69, -106.42, 'America/Ciudad_Juarez'], [29.07, -110.96, 'America/Hermosillo'], [23.25, -106.41, 'America/Mazatlan'],
    [24.14, -110.31, 'America/Mazatlan'], [32.51, -117.04, 'America/Tijuana'],
  ],
  Indonesia: [
    [-6.2, 106.85, 'Asia/Jakarta'], [-7.25, 112.75, 'Asia/Jakarta'], [3.59, 98.67, 'Asia/Jakarta'],
    [-0.03, 109.33, 'Asia/Pontianak'], [-1.24, 116.85, 'Asia/Makassar'], [-5.15, 119.43, 'Asia/Makassar'],
    [-8.65, 115.22, 'Asia/Makassar'], [-3.7, 128.18, 'Asia/Jayapura'], [-2.53, 140.72, 'Asia/Jayapura'],
  ],
  Kazakhstan: [
    [43.24, 76.95, 'Asia/Almaty'], [51.17, 71.43, 'Asia/Almaty'], [49.95, 82.61, 'Asia/Almaty'],
    [53.21, 63.62, 'Asia/Qostanay'], [44.85, 65.51, 'Asia/Qyzylorda'], [50.28, 57.17, 'Asia/Aqtobe'],
    [43.65, 51.2, 'Asia/Aqtau'], [47.11, 51.88, 'Asia/Atyrau'], [51.23, 51.37, 'Asia/Oral'],
  ],
  Mongolia: [[47.89, 106.91, 'Asia/Ulaanbaatar'], [48.0, 91.64, 'Asia/Hovd']],
  'Democratic Republic of the Congo': [
    [-4.32, 15.31, 'Africa/Kinshasa'], [-11.66, 27.48, 'Africa/Lubumbashi'], [0.52, 25.2, 'Africa/Lubumbashi'],
    [-1.68, 29.22, 'Africa/Lubumbashi'],
  ],
  Spain: [[40.42, -3.7, 'Europe/Madrid'], [28.12, -15.43, 'Atlantic/Canary'], [28.47, -16.25, 'Atlantic/Canary']],
  Portugal: [[38.72, -9.14, 'Europe/Lisbon'], [37.74, -25.67, 'Atlantic/Azores'], [32.65, -16.91, 'Atlantic/Madeira']],
  Chile: [[-33.45, -70.67, 'America/Santiago'], [-53.16, -70.91, 'America/Punta_Arenas']],
  Ecuador: [[-2.17, -79.92, 'America/Guayaquil'], [-0.9, -89.6, 'Pacific/Galapagos']],
  Kiribati: [[1.35, 173.0, 'Pacific/Tarawa'], [1.87, -157.4, 'Pacific/Kiritimati']],
  'French Polynesia': [[-17.53, -149.57, 'Pacific/Tahiti']],
}

function validZone(zone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

function zoneFor(country, lat, lng) {
  const anchors = ANCHORS[country]
  if (anchors) {
    let best = anchors[0][2]
    let bestD = Infinity
    const cl = Math.cos((lat * Math.PI) / 180)
    for (const [alat, alng, zone] of anchors) {
      const d = (alat - lat) ** 2 + ((alng - lng) * cl) ** 2
      if (d < bestD) {
        bestD = d
        best = zone
      }
    }
    return best
  }
  return SINGLE[country] ?? null
}

// ---- Cities -------------------------------------------------------------------------------
const raw = JSON.parse(fs.readFileSync(path.join(assets, 'data', 'cities.json'), 'utf8'))
const countries = []
const countryIdx = new Map()
const zones = []
const zoneIdx = new Map()
const missing = new Set()

const rows = []
for (const c of raw) {
  if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue
  let ci = countryIdx.get(c.country)
  if (ci == null) {
    ci = countries.length
    countries.push(c.country)
    countryIdx.set(c.country, ci)
  }
  const zone = zoneFor(c.country, c.lat, c.lng)
  let zi = -1
  if (zone && validZone(zone)) {
    zi = zoneIdx.get(zone)
    if (zi == null) {
      zi = zones.length
      zones.push(zone)
      zoneIdx.set(zone, zi)
    }
  } else {
    missing.add(c.country)
  }
  rows.push([c.name, ci, Math.round(c.lat * 1e4) / 1e4, Math.round(c.lng * 1e4) / 1e4, c.pop | 0, zi])
}
rows.sort((a, b) => b[4] - a[4])

fs.writeFileSync(
  path.join(out, 'world-cities.json'),
  JSON.stringify({ version: 1, fields: ['name', 'country', 'lat', 'lng', 'pop', 'zone'], countries, zones, rows }),
)
console.log(`cities: ${rows.length} rows, ${countries.length} countries, ${zones.length} zones`)
if (missing.size) console.warn('countries without zone (longitude estimate used):', [...missing].join(', '))

// ---- Ayat of the day ------------------------------------------------------------------------
const plan = JSON.parse(fs.readFileSync(path.join(assets, 'data', 'ayah_of_day.json'), 'utf8'))
const surahCache = new Map()
const chapters = JSON.parse(fs.readFileSync(path.join(assets, 'data', 'chapters_en.json'), 'utf8'))
const chapterName = (n) => {
  const list = Array.isArray(chapters) ? chapters : chapters.chapters ?? []
  const ch = list.find((x) => (x.id ?? x.number ?? x.chapter) === n)
  return ch ? (ch.name_simple ?? ch.transliteration ?? ch.name ?? `Surah ${n}`) : `Surah ${n}`
}
const ayat = plan.map(({ dayOfYear, surahNumber, ayahNumber }) => {
  if (!surahCache.has(surahNumber)) {
    surahCache.set(
      surahNumber,
      JSON.parse(fs.readFileSync(path.join(assets, 'quran', `ayahs_${surahNumber}.json`), 'utf8')),
    )
  }
  const verse = surahCache.get(surahNumber).find((a) => a.ayah === ayahNumber)
  return {
    d: dayOfYear,
    s: surahNumber,
    a: ayahNumber,
    n: chapterName(surahNumber),
    ar: verse?.arabic ?? '',
    en: verse?.translations?.['en.sahih'] ?? '',
  }
})
fs.writeFileSync(path.join(out, 'ayat.json'), JSON.stringify(ayat))
console.log(`ayat: ${ayat.length}`)

// ---- 99 Names --------------------------------------------------------------------------------
const asma = JSON.parse(fs.readFileSync(path.join(assets, 'data', 'asma_ul_husna.json'), 'utf8'))
fs.writeFileSync(
  path.join(out, 'asma.json'),
  JSON.stringify(asma.map((x) => ({ n: x.number, ar: x.arabic, tr: x.transliteration, en: x.meaning }))),
)
console.log(`asma: ${asma.length}`)

// ---- Reflections: curated, self-contained verses for the screen ------------------------------
// Prayer, remembrance, patience, hope. Text comes straight from the Noble Salah Quran files.
const REFLECTIONS = [
  [2, 45], [2, 152], [2, 153], [2, 186], [2, 238], [3, 8], [3, 139], [3, 190], [3, 191],
  [4, 103], [7, 205], [9, 51], [11, 114], [13, 28], [14, 7], [14, 40], [17, 78], [17, 79], [20, 14],
  [20, 114], [20, 130], [21, 87], [23, 1], [23, 2], [29, 45], [29, 69], [33, 41], [33, 42], [39, 53],
  [40, 60], [50, 16], [51, 56], [55, 13], [62, 9], [62, 10], [65, 3], [87, 14],
  [87, 15], [93, 3], [93, 5], [94, 5], [94, 6], [94, 7], [94, 8], [107, 4], [107, 5], [112, 1],
  [36, 40], [21, 33], [36, 38], [2, 115], [25, 63], [31, 17], [76, 25], [76, 26],
]
const reflections = []
for (const [s, a] of REFLECTIONS) {
  if (!surahCache.has(s)) surahCache.set(s, JSON.parse(fs.readFileSync(path.join(assets, 'quran', `ayahs_${s}.json`), 'utf8')))
  const v = surahCache.get(s).find((x) => x.ayah === a)
  if (!v) continue
  reflections.push({ s, a, n: chapterName(s), ar: v.arabic, en: v.translations?.['en.sahih'] ?? '' })
}
fs.writeFileSync(path.join(out, 'reflections.json'), JSON.stringify(reflections))
console.log(`reflections: ${reflections.length}`)
