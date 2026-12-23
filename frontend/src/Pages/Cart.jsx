import { Link } from 'react-router-dom'
import { ArrowBackOutlined, ArrowForwardOutlined, AddOutlined, RemoveOutlined, LockOutlined } from '@mui/icons-material'
import { useCart } from '../context/CartContext'
import { swatches, colorImage, productPath } from '../utils/variants'
import { useCatalog } from '../api/Woocommerce'
import editorial from '../assets/hd9.jpg'

const money = value => '₦' + Number(value).toLocaleString('en-NG')
const serif = {fontFamily: '"Cormorant Garamond", Georgia, serif'}
const label = 'uppercase tracking-[.16em] text-xs font-medium'

export default function CartPage() {
  const {cart, cartCount, cartTotal, removeFromCart, updateQty} = useCart()
  const catalog = useCatalog()
  const products = new Map(catalog.map(product => [product.id,product]))
  return <main className="min-h-screen bg-[#faf9f6] text-[#211e1b] pt-36 pb-32 px-5 sm:px-10 lg:px-[7vw]">
    <div className="max-w-[1350px] mx-auto">
      <Link className="inline-flex items-center gap-2 text-sm hover:underline underline-offset-4" to="/shop">
        <ArrowBackOutlined fontSize="small"/> Continue shopping
      </Link>
      <div className="mt-9 mb-10 sm:mb-14 flex items-end justify-between gap-3">
        <h1 style={serif} className="text-[clamp(3.6rem,7.4vw,7.8rem)] leading-[.95] tracking-[-.055em]">Your <i>bag</i></h1>
        <p aria-live="polite" className={label + ' text-[#792632] pb-1'}>{cartCount} {cartCount === 1 ? 'piece' : 'pieces'}</p>
      </div>
      {!cart.length ? <div className="grid md:grid-cols-2 bg-[#eeeae3]">
        <img src={editorial} alt="" className="w-full h-[32vh] md:h-[54vh] object-cover object-[center_25%]"/>
        <div className="self-center p-8 lg:p-16">
          <h2 className="text-4xl sm:text-5xl tracking-tight" style={serif}>Your bag is empty.</h2>
          <Link to="/shop" className="inline-flex mt-8 items-center gap-6 border-b pb-2">Explore the latest pieces <ArrowForwardOutlined/></Link>
        </div>
      </div> : <div className="grid lg:grid-cols-[1fr_minmax(330px,34%)] gap-10 xl:gap-20">
        <section aria-label="Bag items" className="border-t border-stone-400">
          {cart.map(item => {
            const product = products.get(item.id)
            const variant = product?.variations?.find(v => v.id === item.variationId)
            const max = variant?.stock ?? item.maxQty
            const image = colorImage(item,item.color) || product?.images?.[0]?.src || item.img
            const url = productPath(item,item.color) + (item.size ? (item.color ? '&' : '?') + 'size=' + encodeURIComponent(item.size) : '')
            return <article key={item.key} className="flex gap-4 sm:gap-7 py-6 sm:py-8 border-b border-stone-300">
              <Link to={url} className="w-[33%] max-w-48 shrink-0 self-start overflow-hidden bg-stone-200">
                <img src={image?.startsWith('http') ? '/api/proxy-image?src='+encodeURIComponent(image) : image}
                  alt={item.name + ' in ' + item.color} className="w-full aspect-[3/4] object-cover object-top motion-safe:transition-transform duration-500 hover:scale-105"/>
              </Link>
              <div className="flex-1 min-w-0 flex flex-col">
                <p className={label + ' text-[#792632]'}>{item.category}</p>
                <div className="flex flex-wrap justify-between items-baseline gap-2 mt-2">
                  <Link to={url} style={serif} className="text-2xl sm:text-3xl leading-tight tracking-tight font-semibold">{item.name}</Link>
                  <p className="font-medium tabular-nums">{money(item.price*item.qty)}</p>
                </div>
                <div className="flex items-center flex-wrap gap-2 mt-4 text-sm">
                  <span className="rounded-full size-4 border border-black/15" style={{backgroundColor:swatches[item.color] || item.color}}/>
                  {item.color}<span className="text-stone-400">/</span> Size {item.size}
                </div>
                {variant && !variant.available && <p className="mt-2 text-[#792632]">No longer available</p>}
                <div className="mt-auto pt-5 flex flex-wrap gap-3 justify-between items-center">
                  <div className="flex items-center border border-stone-300 text-sm">
                    <button aria-label="Decrease quantity" className="size-9 disabled:opacity-30" disabled={item.qty<=1} onClick={()=>updateQty(item.key,item.qty-1)}><RemoveOutlined fontSize="small"/></button>
                    <span className="min-w-6 text-center">{item.qty}</span>
                    <button aria-label="Increase quantity" className="size-9 disabled:opacity-30" disabled={max!=null && item.qty>=max} onClick={()=>updateQty(item.key,item.qty+1)}><AddOutlined fontSize="small"/></button>
                  </div>
                  <button onClick={()=>removeFromCart(item.key)} className="py-2 text-sm underline underline-offset-4 text-stone-600 hover:text-[#792632]">Remove</button>
                </div>
              </div>
            </article>
          })}
        </section>
        <aside className="self-start lg:sticky lg:top-32 bg-[#efece6] p-6 xl:p-9 border-t-2 border-[#792632]">
          <h2 style={serif} className="text-4xl tracking-tight">Order summary</h2>
          <dl className="mt-8 space-y-4 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(cartTotal)}</dd></div>
            <div className="flex justify-between gap-2"><dt>Delivery</dt><dd>Calculated at checkout</dd></div>
            <div className="border-t border-stone-400/60 pt-5 flex justify-between text-lg font-semibold"><dt>Before delivery</dt><dd>{money(cartTotal)}</dd></div>
          </dl>
          <Link to="/checkout" className="mt-7 flex items-center justify-between px-5 py-5 bg-[#651f2b] text-white hover:bg-[#42121b] transition-colors">
            <span className={label}>Checkout</span><ArrowForwardOutlined/>
          </Link>
          <p className="mt-4 flex items-center gap-2 text-sm text-stone-700"><LockOutlined fontSize="small"/> Stock is checked before payment.</p>
        </aside>
      </div>}
    </div>
  </main>
}
