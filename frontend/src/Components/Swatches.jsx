import { useState } from 'react'
import { colorsOf, swatches } from '../utils/variants'

export default function Swatches({ product, selected, onChange }) {
  const colors = colorsOf(product)
  const [choice, setChoice] = useState(0)
  const current = selected ?? choice
  if (!colors.length) return null
  return <div className="flex items-center gap-1 flex-wrap mt-1" role="group" aria-label={'Colors for ' + product.name}>
    {colors.map((name, i) => (
      <button type="button" key={name} aria-label={name} title={name} aria-pressed={current === i}
        onClick={e => { e.stopPropagation(); setChoice(i); onChange?.(i) }}
        className="h-7 w-7 flex items-center justify-center cursor-pointer">
        <span style={{ backgroundColor: swatches[name] || name }}
          className={'block w-[17px] h-[17px] rounded-full border border-black/15 hover:scale-110 transition-transform ' + (current === i ? 'outline outline-offset-2 outline-black' : '')} />
      </button>
    ))}
    <span className="text-xs text-stone-600 ml-1" aria-live="polite">{colors[current]}{current > 0 ? ' · Preview' : ''}</span>
  </div>
}
