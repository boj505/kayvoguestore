import { useSyncExternalStore } from 'react'
import { previews, selectCatalog } from './preview'

const origin = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
const BASE_URL = origin.endsWith('/api') ? origin : origin + '/api'

// All storefront sections share one refresh. WooCommerce checks inventory again at checkout.
let catalog = previews
let pending
let nextRefresh = 0
const subscribers = new Set()
const subscribe = listener => {
  subscribers.add(listener)
  return () => subscribers.delete(listener)
}
const snapshot = () => catalog
export const useCatalog = () => useSyncExternalStore(subscribe, snapshot)

async function download() {
  const rows = []
  for (let page = 1; ; page++) {
    const response = await fetch(BASE_URL + '/products?status=publish&per_page=100&page=' + page, {
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw new Error('Catalog unavailable')
    const batch = await response.json()
    if (!Array.isArray(batch)) throw new Error('Invalid catalog')
    // The sync plugin sends 300px thumbnails. Reuse the high-resolution original
    // only while its content-addressed thumbnail still matches WordPress.
    for (const product of batch) {
      const local = previews.find(p => p.id === product.id && p.thumbnail === product.images?.[0]?.src)
      if (local) product.images[0] = local.images[0]
      rows.push(product)
    }
    if (batch.length < 100) return rows
  }
}

function refresh(force) {
  if (pending || (!force && Date.now() < nextRefresh)) return pending
  pending = download().then(rows => {
    nextRefresh = Date.now() + 60000
    if (JSON.stringify(rows) === JSON.stringify(catalog)) return
    catalog = rows
    subscribers.forEach(listener => listener())
  }).catch(() => {
    nextRefresh = Date.now() + 15000
  }).finally(() => { pending = null })
  return pending
}

async function list(params, groups, force) {
  const request = refresh(force)
  if (force) await request
  let results = selectCatalog(catalog, params, groups)
  if (!results.length && request && catalog === previews && !params.page) {
    await request
    results = selectCatalog(catalog, params, groups)
  }
  return results
}

export const fetchProducts = (params = {}, {force} = {}) => list(params, false, force)
export const fetchCategories = (params = {}, {force} = {}) => list(params, true, force)
export async function fetchProduct(id, {force} = {}) {
  const request = refresh(force)
  const find = () => catalog.find(p => String(p.id) === String(id))
  if (!find() || force) await request
  const item = find()
  if (!item) throw new Error('Product unavailable')
  return item
}

export const clearWcCache = () => { nextRefresh = 0 }
