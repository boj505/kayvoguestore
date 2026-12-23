import { useCatalog } from '../api/Woocommerce'
import Lookbook from './Lookbook'
import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import ProductCard from './ProductCard'
import { fetchProducts, fetchCategories } from '../api/Woocommerce'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/useWishlist'

export default function NewArrivals() {
  const catalog = useCatalog()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [visibleCount, setVisibleCount] = useState(8)
  const [retry, setRetry] = useState(0)
  const cart = useCart()
  const wishlist = useWishlist()

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const categories = await fetchCategories({ per_page: 100 }).catch(() => [])
        const category = categories.find(c => c.slug === 'new-arrivals' || c.name?.toLowerCase() === 'new arrivals')
        const data = await fetchProducts({
          ...(category && { category: category.id }),
          per_page: 50, orderby: 'date', order: 'desc',
        })
        if (active) setProducts(data)
      } catch {
        if (active) setError('Live stock unavailable')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [catalog, retry])

  const visibleProducts = products.slice(0, visibleCount)
  const hasMore = products.length > visibleCount

  const handleViewAll = () => {
    setVisibleCount(products.length)
  }

  return (
    <section
      className="w-full py-12 md:py-20 px-4 md:px-0"
      style={{ backgroundColor: '#faf9f7' }}
    >
      <div className="container mx-auto">
        {/* ── Section Header ─────────────────────────────────────────────── */}
        <div className="mb-8 md:mb-12 flex flex-col md:flex-row md:items-center md:justify-between">
          <div className="flex-1">
            <p
              className="text-label md:text-label uppercase tracking-[0.12em] text-[#605a55] mb-3"
              style={{ fontFamily: 'Clash Display, sans-serif' }}
            >
              Latest drops
            </p>
            <h2
              className="text-[28px] md:text-[42px] leading-tight text-[#111]"
              style={{
                fontFamily: 'Cormorant Garamond, serif',
                fontStyle: 'italic',
                fontWeight: 300,
              }}
            >
              New Arrivals
            </h2>
          </div>
          <Link
            to="/shop?sort=newest"
            className="mt-4 md:mt-0 inline-flex items-center text-label md:text-label uppercase tracking-[0.12em] text-[#111] hover:text-[#555] transition-colors"
            style={{ fontFamily: 'Clash Display, sans-serif' }}
          >
            View all
            <span className="ml-2">→</span>
          </Link>
        </div>

        {/* ── Products Grid ──────────────────────────────────────────────── */}
        {loading || error || !visibleProducts.length ? (
          <Lookbook loading={loading} onRetry={() => setRetry(n => n + 1)} />
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
              {visibleProducts.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={index}
                  onAddToCart={(p) => {
                    try {
                      const extractUrl = (img) => {
                        if (!img) return null
                        if (typeof img === 'string') return img
                        return img?.src || img?.url || img?.source_url || img?.media_link || null
                      }

                      cart.addToCart(
                        { ...p, images: p.images?.map(extractUrl) },
                        'M',
                        'Default',
                        1
                      )

                      toast.success(`${p.name} added to bag`, {
                        duration: 2000,
                        description: 'Size M · Qty 1',
                      })
                    } catch (err) {
                      console.error('Error adding to cart:', err)
                      toast.error('Failed to add to bag', { duration: 2000 })
                    }
                  }}
                  onToggleWishlist={(p) => {
                    try {
                      wishlist.toggleWishlist(p)
                    } catch (err) {
                      console.error('Error toggling wishlist:', err)
                    }
                  }}
                  isWishlisted={wishlist?.isWishlisted?.(product.id) || false}
                />
              ))}
            </div>

            {/* ── Load More Button ─────────────────────────────────────────────── */}
            {hasMore && visibleCount < products.length && (
              <div className="flex justify-center mt-8 md:mt-12">
                <button
                  onClick={handleViewAll}
                  className="px-8 md:px-10 py-3 md:py-4 border border-[#111] text-label md:text-label uppercase tracking-[0.12em] text-[#111] hover:bg-[#111] hover:text-white transition-all duration-300"
                  style={{ fontFamily: 'Clash Display, sans-serif' }}
                >
                  Load more
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </section>
  )
}
