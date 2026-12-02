import { useEffect, type CSSProperties } from 'react'
import { PERIOD_LIST } from '../lib/periods'
import { Icon, NobleMark } from './Icons'

const WELCOME_KEY = 'noble-globe:welcomed'

export function hasBeenWelcomed() {
  try {
    return window.localStorage.getItem(WELCOME_KEY) === '1'
  } catch {
    return true
  }
}

export function markWelcomed() {
  try {
    window.localStorage.setItem(WELCOME_KEY, '1')
  } catch {
    // ignore
  }
}

/** First visit: one card that says what this is, then gets out of the way. */
export function WelcomeCard({ onAbout, onClose, onTv }: { onAbout: () => void; onClose: () => void; onTv: () => void }) {
  return (
    <div className="welcome" role="dialog" aria-label="Welcome to Noble Salah">
      <NobleMark size={46} />
      <div className="welcome-copy">
        <p className="eyebrow">Welcome · أهلاً وسهلاً</p>
        <h2>The world at prayer, live.</h2>
        <p>
          Every place on this globe is coloured by the prayer it is in right now. Watch Fajr, Dhuhr, Asr, Maghrib and
          Isha sweep around the Earth, and see 37,000 cities light up as the adhan reaches them.
        </p>
        <div className="welcome-legend">
          {PERIOD_LIST.map((p) => (
            <span key={p.id} style={{ '--swatch': p.color } as CSSProperties}>
              <i />
              {p.label}
            </span>
          ))}
        </div>
        <div className="welcome-actions">
          <button type="button" className="btn btn-gold" onClick={onClose}>
            Explore the globe
          </button>
          <button type="button" className="btn" onClick={onAbout}>
            <Icon name="help" size={16} />
            How it works
          </button>
          <button type="button" className="btn" onClick={onTv}>
            <Icon name="tv" size={16} />
            Masjid TV
          </button>
        </div>
      </div>
      <button type="button" className="btn-icon sm welcome-close" onClick={onClose} aria-label="Close">
        <Icon name="close" size={15} />
      </button>
    </div>
  )
}

const READ: { icon: Parameters<typeof Icon>[0]['name']; title: string; body: string }[] = [
  {
    icon: 'globe',
    title: 'Colours are prayers',
    body: 'Each region wears the colour of the prayer it is in right now, from Fajr at dawn to Isha at night. The bands move west as the Earth turns.',
  },
  {
    icon: 'live',
    title: 'Lights are cities',
    body: '36,943 cities from the Noble Salah atlas. Each glows in its prayer colour and flares as the adhan reaches it.',
  },
  {
    icon: 'waves',
    title: 'Lines are the adhan',
    body: 'Thin bright curves are the exact places where a prayer is beginning this minute. Rings spread from great cities whose call has just begun.',
  },
  {
    icon: 'sun',
    title: 'The true sky',
    body: 'The fiery line is sunrise and sunset. The Sun and Moon sit where they really are, and the Moon shows its real phase.',
  },
]

const TRY: { keys: string; text: string }[] = [
  { keys: 'Click', text: 'any city or anywhere on the globe to see its prayer times, Qibla and sky' },
  { keys: 'Scroll', text: 'to zoom out past the Moon, or in to the dotted continents' },
  { keys: 'T', text: 'time travel: scrub the day, jump to the solstices, watch a year in seconds' },
  { keys: 'O', text: 'Kullun fī falak: from the atom to the ṭawāf, everything in its orbit' },
  { keys: 'D', text: 'Masjid TV: a full-screen display for your prayer hall' },
  { keys: 'H', text: 'hide the interface and just watch' },
]

export function AboutPanel({ onClose, onTv }: { onClose: () => void; onTv: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="about-backdrop" onClick={onClose}>
      <article className="about" role="dialog" aria-label="About Noble Salah" onClick={(e) => e.stopPropagation()}>
        <header className="about-head">
          <NobleMark size={56} />
          <div>
            <p className="eyebrow">About</p>
            <h2>Noble Salah · Living Globe</h2>
            <p className="about-lede">
              At every moment, somewhere on Earth, the adhan is being called. This globe shows where each prayer is
              happening right now, for every city, live.
            </p>
          </div>
          <button type="button" className="btn-icon sm" onClick={onClose} aria-label="Close">
            <Icon name="close" size={15} />
          </button>
        </header>

        <section className="about-grid">
          {READ.map((r) => (
            <div key={r.title} className="about-tile">
              <Icon name={r.icon} size={22} />
              <h3>{r.title}</h3>
              <p>{r.body}</p>
            </div>
          ))}
        </section>

        <section className="about-legend">
          {PERIOD_LIST.map((p) => (
            <span key={p.id} style={{ '--swatch': p.color } as CSSProperties}>
              <i />
              <b>{p.label}</b>
              <small lang="ar">{p.arabic}</small>
            </span>
          ))}
        </section>

        <section>
          <h3 className="about-h">Things to try</h3>
          <ul className="about-try">
            {TRY.map((t) => (
              <li key={t.keys}>
                <kbd>{t.keys}</kbd>
                <span>{t.text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="about-tv">
          <Icon name="tv" size={26} />
          <div>
            <h3>For your masjid</h3>
            <p>
              Masjid TV turns any screen into a prayer-hall display: your masjid’s name, adhan and iqamah times, Jumu’ah,
              a countdown to iqamah, a “silence your phones” screen, and verses that change through the day. It is
              saved on that screen, and a setup link copies it to other screens.
            </p>
            <button type="button" className="btn btn-gold" onClick={onTv}>
              Open Masjid TV
            </button>
          </div>
        </section>

        <footer className="about-foot">
          <p>
            <b>Accuracy.</b> Times are astronomical calculations (adhan-js) using the method you choose in Configure.
            Your local masjid’s timetable may differ by a few minutes.
          </p>
          <p>
            <b>Privacy.</b> No accounts, no tracking. Your city is guessed from your device’s time zone; your precise
            location is used only if you ask, and never leaves your device.
          </p>
          <p>
            <b>Sources.</b> City atlas, the 99 Names and Qur’an text (Sahih International) from the Noble Salah app;
            prayer times by adhan-js. Made by Noble Wave.
          </p>
        </footer>
      </article>
    </div>
  )
}
