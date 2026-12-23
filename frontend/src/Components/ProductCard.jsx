import { colorImage } from '../utils/variants'
import Swatches from './Swatches'
import { colorsOf, productPath } from '../utils/variants'
import { VisibilityOutlined } from '@mui/icons-material'
import { optionsLink } from '../api/checkout'
import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  FavoriteBorderOutlined,
  FavoriteOutlined,
  AddOutlined,
} from '@mui/icons-material'

const fmt = (n) => `₦${Number(n || 0).toLocaleString('en-NG')}`

const fallbackImage = 'https://via.placeholder.com/700x900/f0ede8/111111?text=+'

const getProductImage = (product) => {
  const url = product?.images?.[0]?.src || product?.img || product?.image
  if (!url) return fallbackImage
  return url.startsWith('http') ? `/api/proxy-image?src=${encodeURIComponent(url)}` : url
}

export default function ProductCard({
  product,
  index = 0,
  initialColor = '',
  initialSize = '',
  onQuickView,
  onAddToCart,
  onToggleWishlist,
  isWishlisted = false,
}) {
  const colors = colorsOf(product)
  const [selected, setSelected] = useState(() => Math.max(0, colors.indexOf(initialColor)))
  const path = productPath(product, colors[selected]) + (initialSize ? (colors.length ? '&' : '?') + 'size=' + encodeURIComponent(initialSize) : '')
  const touch = React.useRef(null)
  const navigate = useNavigate()
  const [src, setSrc]           = useState(getProductImage(product))
  const [wished, setWished]     = useState(isWishlisted)
  const [added, setAdded]       = useState(false)
  const [imgLoaded, setImgLoaded] = useState(false)

  useEffect(() => {
    setWished(isWishlisted)
  }, [isWishlisted])

  const handleCardClick = (event) => {
    if (event.target.closest('button, a')) return
    if (product?.id) navigate(path)
  }

  const brand        = product?.categories?.[0]?.name || product?.brand || 'Kayvogue'
  const isOnSale     = product?.on_sale
  const hasDiscount  =
    product?.regular_price &&
    Number(product.regular_price) > Number(product.price)
  const discountPct  = hasDiscount
    ? Math.round((1 - Number(product.price) / Number(product.regular_price)) * 100)
    : null

  const handleWishlist = () => {
    setWished(v => !v)
    onToggleWishlist?.(product)
  }

  const handleCart = () => {
    if (optionsLink(product)) return navigate(path)
    setAdded(true)
    onAddToCart?.(product)
    setTimeout(() => setAdded(false), 1800)
  }

  return (
    <article
      onClick={handleCardClick}
      className="group relative flex flex-col cursor-pointer"
      style={{
        animationDelay: `${(index % 8) * 60}ms`,
        animation: 'fadeUp 0.5s ease both',
      }}
    >
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0);    }
        }
      `}</style>

      {/* ── Image Container ─────────────────────────────────────────────────── */}
      <div className="relative w-full overflow-hidden bg-[#f0ede8]" onTouchStart={e => { touch.current = e.touches[0] }}
        onTouchEnd={e => {
          if (!touch.current || colors.length < 2) return
          const dx = e.changedTouches[0].clientX - touch.current.clientX
          const dy = e.changedTouches[0].clientY - touch.current.clientY
          if (Math.abs(dx) > Math.max(40, Math.abs(dy))) {
            setSelected(i => (i + colors.length - Math.sign(dx)) % colors.length)
          }
        }} style={{ touchAction: colors.length ? 'pan-y pinch-zoom' : 'auto', aspectRatio: '3/4' }}>

        {/* Shimmer skeleton while loading */}
        {!imgLoaded && (
          <div className="absolute inset-0 bg-gradient-to-r from-[#f0ede8] via-[#e8e4de] to-[#f0ede8] animate-pulse" />
        )}

        <Link to={path} tabIndex={-1}>
          <img
            src={colorImage(product, colors[selected]) || src}
            alt={[product.name, colors[selected]].filter(Boolean).join(' — ')}
            loading="lazy"
            onLoad={() => setImgLoaded(true)}
            onError={() => setSrc(fallbackImage)}
            className={`h-full w-full object-cover transition-all duration-700 group-hover:scale-[1.04] ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </Link>

        {/* ── Badges ──────────────────────────────────────────────────────── */}
        {isOnSale && discountPct && (
          <span
            className="absolute left-3 top-3 bg-[#111] px-2 py-0.5 text-label uppercase tracking-[0.12em] text-white"
            style={{ fontFamily: 'Clash Display, sans-serif' }}
          >
            −{discountPct}%
          </span>
        )}

        {/* ── Wishlist (top-right) ─────────────────────────────────────────── */}
        <button
          onClick={handleWishlist}
          title={wished ? "Remove from wishlist" : "Save to wishlist"} aria-pressed={wished} aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute right-2 top-2 bg-white/95 size-9 rounded-full hover:scale-105 transition-transform"
        >
          {wished
            ? <FavoriteOutlined    style={{ fontSize: 21, color: '#111' }} />
            : <FavoriteBorderOutlined style={{ fontSize: 21, color: '#111' }} />}
        </button>

        {onQuickView && <button title="Quick view" aria-label={'Quick view ' + product.name}
          onClick={() => onQuickView({...product, previewIndex: selected, initialSize})}
          className="absolute top-[50px] right-2 rounded-full bg-white/90 size-9 hover:bg-white cursor-pointer">
          <VisibilityOutlined style={{fontSize:20}}/>
        </button>}
        {product.stock_status === 'outofstock' ? (
          <span className="absolute bottom-3 left-3 bg-white/95 px-3 py-1 text-xs uppercase tracking-wider">Out of stock</span>
        ) : <>
        {/* ── Add to Cart — slides up on hover ────────────────────────────── */}
        <div className="absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out">
          <button
            onClick={handleCart}
            className={`w-full py-3 text-label uppercase tracking-[0.12em] transition-colors duration-200 flex items-center justify-center gap-2 ${
              added
                ? 'bg-[#111] text-white'
                : 'bg-white/95 backdrop-blur-sm text-[#111] hover:bg-[#111] hover:text-white'
            }`}
            style={{ fontFamily: 'Clash Display, sans-serif' }}
          >
            {added ? (
              <>
                <span>Added</span>
                <span className="text-base leading-none">·</span>
              </>
            ) : (
              <>
                <AddOutlined style={{ fontSize: '0.8125rem' }} />
                <span>{optionsLink(product) ? 'Select options' : 'Add to Bag'}</span>
              </>
            )}
          </button>
        </div>

        {/* Mobile cart button (always visible on small screens) */}
        <button
          onClick={handleCart}
          aria-label={optionsLink(product) ? 'Select options' : 'Add to cart'}
          className="sm:hidden absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center bg-white/90 backdrop-blur-sm shadow-sm"
        >
          <AddOutlined style={{ fontSize: 16 }} />
        </button>
        </>}
      </div>

      {/* ── Product Info ─────────────────────────────────────────────────────── */}
      <div className="mt-3.5 flex flex-col gap-1 px-0.5">

        {/* Brand */}
        <p
          className="text-label uppercase tracking-[0.12em] text-[#605a55]"
          style={{ fontFamily: 'Clash Display, sans-serif' }}
        >
          {brand}
        </p>

        {/* Name */}
        <Link to={path} className="group/link">
          <h3
            className="text-[18px] font-semibold leading-snug text-[#111] line-clamp-2 group-hover/link:text-[#555] transition-colors"
            style={{ fontFamily: 'Cormorant Garamond, serif' }}
          >
            {product.name}
          </h3>
        </Link>

        {/* Price row */}
        <div className="mt-0.5 flex items-baseline gap-2">
          <span
            className="text-[15px] font-medium tracking-wide text-[#111]"
            style={{ fontFamily: 'Clash Display, sans-serif' }}
          >
            {fmt(product.price)}
          </span>
          {hasDiscount && (
            <span
              className="text-label text-[#605a55] line-through"
              style={{ fontFamily: 'Clash Display, sans-serif' }}
            >
              {fmt(product.regular_price)}
            </span>
          )}
        </div>
        <Swatches product={product} selected={selected} onChange={setSelected}/>
      </div>
    </article>
  )
}