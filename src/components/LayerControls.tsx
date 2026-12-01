import type { CSSProperties } from 'react'
import { PERIOD_LIST } from '../lib/periods'

type Props = {
  bandOpacity: number[]
  onBandOpacity: (index: number, value: number) => void
  flowOn: boolean
  onFlowOn: (on: boolean) => void
  flow: number
  onFlow: (value: number) => void
}

/** Per-prayer colour layer opacity + the optional westward-flowing colour waves. */
export function LayerControls({ bandOpacity, onBandOpacity, flowOn, onFlowOn, flow, onFlow }: Props) {
  const setAll = (fn: (i: number) => number) => [0, 1, 2, 3, 4, 5].forEach((i) => onBandOpacity(i, fn(i)))
  return (
    <div className="layer-controls">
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
