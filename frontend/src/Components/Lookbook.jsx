import { useRef, useState } from 'react'
import { Close, Add } from '@mui/icons-material'
import charcoal from '../assets/hd15.jpg'
import rose from '../assets/sw15.jpg'
import sand from '../assets/jg5.jpg'
import green from '../assets/hd1.jpg'
import mocha from '../assets/jg15.jpg'
import stripe from '../assets/jg14.jpg'
import grey from '../assets/jg3.jpg'
import black from '../assets/jg8.jpg'
import olive from '../assets/jg13.jpg'

const arrivals = [
  [charcoal, 'Charcoal hoodie'], [rose, 'Rose crewneck'],
  [sand, 'Stone joggers'], [green, 'Forest pullover'],
]
const pants = [
  [mocha, 'Relaxed caramel'], [stripe, 'Side stripe'], [grey, 'Heather grey'],
  [black, 'Washed black'], [olive, 'Soft olive'], [sand, 'Pale stone'],
]

export default function Lookbook({ joggers, rail, loading, onRetry }) {
  const dialog = useRef(null)
  const [photo, setPhoto] = useState(null)
  return <>
    <div ref={rail} className={joggers ? 'carousel-scroll' : 'grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6'}>
      {(joggers ? pants : arrivals).map(([image, label]) => (
        <button key={image} className={'group text-left ' + (joggers ? 'product-card' : '')}
          onClick={() => { setPhoto([image, label]); dialog.current.showModal() }}>
          <span className="block overflow-hidden aspect-[4/5] bg-stone-100">
            <img loading="lazy" src={image} alt="" className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-105"/>
          </span>
          <span className="flex items-center justify-between text-sm mt-3">{label}<Add fontSize="small"/></span>
        </button>
      ))}
    </div>
    <p role="status" className="text-center text-xs mt-6 text-stone-600">
      Lookbook only · {loading ? 'Checking stock…' : <>No live stock to display. <button className="underline" onClick={onRetry}>Retry</button></>}
    </p>
    <dialog className="m-auto max-w-[90vw] backdrop:bg-black/70" ref={dialog} aria-label="Lookbook" onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
      <button className="absolute top-3 right-3 bg-white rounded-full p-2" aria-label="Close lookbook" onClick={() => dialog.current.close()}><Close/></button>
      {photo && <figure><img src={photo[0]} alt={photo[1]} className="max-h-[70svh]"/><figcaption className="p-4">{photo[1]} · Lookbook</figcaption></figure>}
    </dialog>
  </>
}
