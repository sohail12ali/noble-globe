# Noble Salah — Living Globe

**https://salah-globe.noble-wave.com** (canonical) · mirrors: noble-salah.pages.dev, sohail12ali.github.io/noble-globe

A living Earth where every city glows in the prayer it is keeping. Watch the adhan roll
across 36,943 cities beneath the true sun and moon, and put it on the masjid TV.

> وَكُلٌّ فِى فَلَكٍ يَسْبَحُونَ — *“…each, in an orbit, is swimming.”* (Yā-Sīn 36:40)

## What’s inside

**Living Earth**
- Photoreal day/night Earth with civil–nautical–astronomical twilight, ocean sun-glint,
  Rayleigh-blue atmosphere and drifting procedural clouds.
- Prayer colour layers as luminous veils, each with its own opacity (Fajr … Isha), plus
  optional westward-flowing colour waves (the direction each prayer sweeps the planet).
- 36,943 city lights from the Noble Salah atlas, coloured on the GPU by the prayer each
  city is in, flaring up the moment the adhan reaches it.
- Adhan ripples spreading from great cities where the call has just begun.
- The true Sun (with lens flare) and Moon (real ephemeris, phase lit by the real sun),
  the Moon’s orbit, and a Milky Way sky. Zoom out to frame the Earth–Moon system.
- Live wavefront curves, 3D Qibla geodesic, time machine and seasons, three surface styles
  (Living Earth, Prayer Bands, Astrolabe).

**Kullun fī falak** — an orbits card (press `O`): electrons around the nucleus, the Moon
around the Earth, planets around the Sun, the Sun around the galaxy, pilgrims around the
Kaaba — with Yā-Sīn 36:40, Al-Anbiyāʾ 21:33 and Yā-Sīn 36:38.

**Masjid TV** (`?display=masjid`, or press `D`)
- 16:9 dashboard readable across a prayer hall: big clock, Hijri + Gregorian date,
  adhan and iqamah times (offset or fixed), Jumu’ah, next-event countdown.
- Adhan screen → iqamah countdown → “silence your phones” screen during congregation.
- Live “around the world now” feed and the population share in each prayer.
- Ticker: ayah of the day, the 99 Names, orbits, sky facts, your own announcement.
- Cinematic globe tour (your masjid → a city where the adhan just began → Makkah → next).
- Keeps the screen awake, hides the cursor, drifts a few pixels against burn-in.

**Learn as you watch** — Reflection cards bring a verse (curated: prayer, remembrance,
patience, hope; Sahih International) every minute; the TV strip scrolls the 99 Names and dhikr.

**Interface** — every part can be hidden: header, dock, inspector (`H` hides all, `I`, `B`).
The app opens on the visitor’s home city, guessed from the device time zone (no network
request, no prompt), refined only if location was already granted.

## Develop

```bash
npm install
npm run dev
```

Data is generated from the sibling `noble-salah` repo and committed under `public/data`:

```bash
node scripts/build-data.mjs ../noble-salah   # cities, ayat, 99 Names, reflections
node scripts/make-icon.mjs                   # favicon from the mark geometry
```

## Deploy

Pushing to `main` builds and publishes to GitHub Pages (`.github/workflows/pages.yml`).

Prayer times are astronomical calculations (adhan-js). Local mosque times may differ by a few minutes.
