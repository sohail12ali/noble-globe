import type { CSSProperties } from 'react'
import { PERIOD_LIST } from '../lib/periods'
import type { LandDots } from '../globe/PrayerGlobe'

type Props = {
  bandOpacity: number[]
  onBandOpacity: (index: number, value: number) => void
  flowOn: boolean
  onFlowOn: (on: boolean) => void
  flow: number
  onFlow: (value: number) => void
  landDots: LandDots
  onLandDots: (patch: Partial<LandDots>) => void
}

/** Per-prayer colour layer opacity + the optional westward-flowing colour waves. */
export function LayerControls({ bandOpacity, onBandOpacity, flowOn, onFlowOn, flow, onFlow, landDots, onLandDots }: Props) {
  const setAll = (fn: (i: number) => number) => [0, 1, 2, 3, 4, 5].forEach((i) => onBandOpacity(i, fn(i)))
  return (
    <div className="layer-controls">
      <div className="land-style">
        <span className="opacity-name">Land style</span>
        <div className="seg-mini" role="group" aria-label="Land style">
          <button type="button" aria-pressed={!landDots.on} onClick={() => onLandDots({ on: false })}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 13c2-5 5-7 8-6s4 3 6 2v7H3z" fill="currentColor" opacity=".8" />
            </svg>
            Filled
          </button>
          <button type="button" aria-pressed={landDots.on} onClick={() => onLandDots({ on: true })}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {[4, 8, 12, 16].flatMap((x) =>
                [8, 12, 16].map((y) => (x === 4 && y === 8) || (x === 16 && y === 8) ? null : <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="currentColor" />),
              )}
            </svg>
            Dotted
          </button>
        </div>
      </div>
      {landDots.on ? (
        <div className="dots-config">
          <label className="opacity-row">
            <span className="swatch dots-swatch" />
            <span className="opacity-name">Density</span>
            <input
              type="range"
              min={0}
              max={100}
              // left = sparse (3.5°), right = dense (0.6°)
              value={Math.round(((3.5 - landDots.step) / 2.9) * 100)}
              onChange={(e) => onLandDots({ step: +(3.5 - (Number(e.target.value) / 100) * 2.9).toFixed(2) })}
              aria-label="Dot density"
            />
            <span className="opacity-val">{landDots.step.toFixed(1)}°</span>
          </label>
          <label className="opacity-row">
            <span className="swatch dots-swatch" />
            <span className="opacity-name">Dot size</span>
            <input
              type="range"
              min={25}
              max={95}
              value={Math.round(landDots.size * 100)}
              onChange={(e) => onLandDots({ size: Number(e.target.value) / 100 })}
              aria-label="Dot size"
            />
            <span className="opacity-val">{Math.round(landDots.size * 100)}%</span>
          </label>
          <label className="opacity-row">
            <span className="swatch dots-swatch" />
            <span className="opacity-name">Map below</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(landDots.base * 100)}
              onChange={(e) => onLandDots({ base: Number(e.target.value) / 100 })}
              aria-label="How much of the map shows between dots"
            />
            <span className="opacity-val">{Math.round(landDots.base * 100)}%</span>
          </label>
          <div className="flow-row">
            <button
              type="button"
              className="switch"
              role="switch"
              aria-checked={landDots.ocean}
              onClick={() => onLandDots({ ocean: !landDots.ocean })}
            >
              <span className="switch-knob" />
            </button>
            <span className="opacity-name">Dots on the oceans</span>
          </div>
        </div>
      ) : null}

      {PERIOD_LIST.map((item, i) => (
        <label key={item.id} className="opacity-row" style={{ '--swatch': item.color } as CSSProperties}>
          <span className="swatch" />
          <span className="opacity-name">{item.label}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(bandOpacity[i] * 100)}
            onChange={(e) => onBandOpacity(i, Number(e.target.value) / 100)}
            aria-label={`${item.label} layer opacity`}
          />
          <span className="opacity-val">{Math.round(bandOpacity[i] * 100)}%</span>
        </label>
      ))}
      <div className="opacity-presets">
        <button type="button" onClick={() => setAll(() => 1)}>
          All on
        </button>
        <button type="button" onClick={() => setAll((i) => (i === 1 ? 0 : 1))}>
          Five prayers
        </button>
        <button type="button" onClick={() => setAll(() => 0)}>
          Natural Earth
        </button>
      </div>

      <div className="flow-row">
        <button
          type="button"
          className="switch"
          role="switch"
          aria-checked={flowOn}
          onClick={() => onFlowOn(!flowOn)}
        >
          <span className="switch-knob" />
        </button>
        <span className="opacity-name">Flowing colour waves</span>
      </div>
      {flowOn ? (
        <label className="opacity-row is-flow">
          <span className="swatch flow-swatch" />
          <span className="opacity-name">Strength</span>
          <input
            type="range"
            min={5}
            max={100}
            value={Math.round(flow * 100)}
            onChange={(e) => onFlow(Number(e.target.value) / 100)}
            aria-label="Colour wave strength"
          />
          <span className="opacity-val">{Math.round(flow * 100)}%</span>
        </label>
      ) : null}
      <p className="layers-hint">Waves drift west, the way each prayer sweeps around the turning Earth.</p>
    </div>
  )
}
