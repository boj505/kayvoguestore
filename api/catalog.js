const crypto = require('node:crypto')
const express = require('express')

const maxAge = 60 * 60 * 1000
const digest = data => crypto.createHash('sha256').update(data).digest('hex')
const matchIds = (list, id) => String(list).split(',').includes(String(id))

function select(rows, q, categories) {
  let results = rows.filter(row => {
    if (q.include && !matchIds(q.include, row.id)) return false
    if (q.exclude && matchIds(q.exclude, row.id)) return false
    if (q.slug && q.slug !== row.slug) return false
    const names = [row.name, ...(row.categories || []).map(c => c.name)]
    if (q.search && !names.join(' ').toLowerCase().includes(String(q.search).toLowerCase())) return false
    if (categories) return true
    if (q.category && !row.categories.some(c => matchIds(q.category, c.id) || c.slug === q.category)) return false
    if (q.stock_status && row.stock_status !== q.stock_status) return false
    if (q.min_price && +row.price < +q.min_price) return false
    if (q.max_price && +row.price > +q.max_price) return false
    if (q.on_sale && String(row.on_sale) !== q.on_sale) return false
    if (q.featured && String(row.featured) !== q.featured) return false
    return true
  })
  const field = { price:'price', popularity:'total_sales', count:'count', rating:'average_rating', id:'id' }[q.orderby]
  const direction = q.order === 'asc' ? 1 : -1
  if (field) results.sort((a,b) => direction * (a[field] - b[field]))
  else if (q.orderby === 'name' || categories) results.sort((a,b) => a.name.localeCompare(b.name))
  else if (direction === 1) results.reverse()
  const size = Math.min(100, Math.max(1, parseInt(q.per_page, 10) || 10))
  const start = (Math.max(1, parseInt(q.page, 10) || 1) - 1) * size
  return results.slice(start, start + size)
}

module.exports = function catalog(app, keyHash, site) {
  let snapshot
  const active = () => snapshot && Date.now() - snapshot.time < maxAge

  app.post('/api/catalog-sync', (req, res, next) => {
    const hash = digest(req.get('Authorization') || '')
    if (!crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(keyHash))) return res.sendStatus(403)
    next()
  }, express.json({ limit: '20mb' }), (req, res) => {
    const products = req.body?.products
    if (req.body?.site !== site || !Array.isArray(products)) return res.sendStatus(400)
    const categories = new Map()
    const photos = new Map()
    for (const product of products) {
      if (!Number.isSafeInteger(product?.id) || !product.name || product.status !== 'publish' ||
          !Array.isArray(product.categories) || !Array.isArray(product.images)) return res.sendStatus(400)
      product.synced = true
      for (const category of product.categories) {
        if (!category?.id || !category.name) return res.sendStatus(400)
        if (!categories.has(category.id)) categories.set(category.id, { ...category, count: 0 })
        categories.get(category.id).count++
      }
      for (const photo of product.images) {
        if (!['image/jpeg','image/png','image/webp'].includes(photo?.mime) || typeof photo.bytes !== 'string') return res.sendStatus(400)
        const bytes = Buffer.from(photo.bytes, 'base64')
        const id = digest(bytes)
        photos.set(id, { mime: photo.mime, bytes })
        delete photo.bytes
        photo.src = '/api/catalog-images/' + id
      }
    }
    snapshot = { time: Date.now(), products, categories: [...categories.values()], photos,
      paystack: req.body.paystack === true, currency: req.body.currency }
    res.json({ products: products.length, images: photos.size })
  })

  app.get('/api/catalog-images/:id', (req, res) => {
    const photo = active() && snapshot.photos.get(req.params.id)
    if (!photo) return res.sendStatus(404)
    res.set('X-Content-Type-Options','nosniff').type(photo.mime).send(photo.bytes)
  })

  app.get('/api/catalog-status', (req, res) => {
    res.set('Cache-Control','no-store').json(active()
      ? { synced: true, updated: snapshot.time, products: snapshot.products.length, images: snapshot.photos.size }
      : { synced: false })
  })

  // Read-only estimate. Only WooCommerce can reserve stock and accept an order.
  app.post('/api/checkout-review', express.json({limit: '32kb'}), (req, res) => {
    res.set('Cache-Control', 'no-store')
    if (!active() || snapshot.currency !== 'NGN') {
      return res.status(503).json({message: 'Stock updates are unavailable. Please retry before paying.'})
    }
    const {state, lines} = req.body || {}
    if (typeof state !== 'string' || !/^[A-Za-z ]{3,24}$/.test(state) ||
        !Array.isArray(lines) || !lines.length || lines.length > 240) return res.sendStatus(400)
    const fee = state === 'Lagos' ? 1200 : state === 'FCT' ? 1500 : 1800
    const seen = new Set()
    const items = []
    let total = fee
    for (const line of lines) {
      const {product_id, variation_id, quantity} = line || {}
      const product = snapshot.products.find(p => p.id === product_id)
      const option = product?.type === 'variable'
        ? product.variations?.find(v => v.id === variation_id)
        : product?.type === 'simple' && variation_id == null ? product : null
      if (!option?.available || product.stock_status !== 'instock' || seen.has(option.id) ||
          !Number.isSafeInteger(quantity) || quantity < 1 || (option.single && quantity > 1) ||
          (option.stock != null && quantity > option.stock) ||
          !Number.isFinite(+option.price) || +option.price <= 0) {
        return res.status(409).json({message: 'This selection is no longer available. Please check your bag.'})
      }
      seen.add(option.id)
      const amount = Number(option.price) * quantity
      items.push({product_id, variation_id, quantity, color:option.color, size:option.size, total:amount})
      total += amount
    }
    res.json({items, fee, total, paystack:snapshot.paystack})
  })

  // Use a fresh push for public catalog reads.
  app.get(['/api/products','/api/products/:id'], (req, res, next) => {
    if (!active()) return next()
    res.set('X-Catalog-Source','wordpress-sync')
    const id = req.params.id
    if (id === 'categories') return res.json(select(snapshot.categories, req.query, true))
    if (!id) return res.json(select(snapshot.products, req.query, false))
    const product = snapshot.products.find(p => String(p.id) === id)
    if (!product) return res.sendStatus(404)
    res.json(product)
  })
}
