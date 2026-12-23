import { colorImage } from '../utils/variants'
import { useRef, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Close } from '@mui/icons-material'
import Swatches from './Swatches'
import { colorsOf, sizesOf, productPath, swatches } from '../utils/variants'

export default function QuickViewModal({ product, onClose }) {
  const dialog = useRef(null)
  const [color, setColor] = useState(product.previewIndex || 0)
  const [size, setSize] = useState(product.initialSize || '')
  const colors = colorsOf(product)
  const image = colorImage(product, colors[color]) || product.images?.[0]?.src || product.image || '/logo.png'
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])
  return <dialog ref={dialog} onCancel={onClose} onClick={e => { if (e.target === dialog.current) onClose() }}
    aria-label="Quick view" className="m-auto w-[min(92vw,820px)] max-h-[90svh] backdrop:bg-black/60 text-stone-900 bg-white">
    <div className="grid md:grid-cols-2">
      <button onClick={onClose} aria-label="Close quick view" className="absolute top-3 right-3 z-10 rounded-full p-2 bg-white cursor-pointer"><Close/></button>
      <img src={image.startsWith('http') ? '/api/proxy-image?src=' + encodeURIComponent(image) : image}
        alt={product.name} className="h-[32svh] md:h-full w-full object-contain bg-stone-100" />
      <div className="p-6 md:p-10 my-auto">
        <p className="text-xs tracking-widest uppercase">{product.categories?.[0]?.name}</p>
        <h2 className="text-3xl mt-3 tracking-tight">{product.name}</h2>
        <p className="mt-2">₦{Number(product.price).toLocaleString('en-NG')}</p>
        <p className="text-sm leading-relaxed text-stone-600 my-5">{product.description?.replace(/<[^>]+>/g,'')}</p>
        <Swatches product={product} selected={color} onChange={setColor}/>
        {color > 0 && <p className="text-xs mt-2 pl-2 border-l-8" style={{borderColor:swatches[colors[color]]}}>AI color preview. Original color is {colors[0]}.</p>}
        <div className="flex gap-2 my-4">{sizesOf(product).map(s => <button key={s} aria-pressed={size===s} onClick={()=>setSize(s)}
          className="border border-stone-300 size-10 text-sm aria-pressed:bg-black aria-pressed:text-white cursor-pointer">{s}</button>)}</div>
        {product.stock_status === 'outofstock' && <p className="text-sm text-[#792632] mb-3">Out of stock</p>}
        <Link to={productPath(product, colors[color]) + (size ? (colors.length ? '&' : '?') + 'size=' + encodeURIComponent(size) : '')}
          onClick={onClose} className="block text-center bg-black text-white py-4 text-xs uppercase tracking-widest">View product →</Link>
      </div>
    </div>
  </dialog>
}
