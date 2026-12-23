import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkoutLink, variationOf, orderLine } from '../src/api/checkout.js'

const catalog = JSON.parse(readFileSync(new URL('../src/api/preview.json', import.meta.url)))
test('Each WooCommerce color and size resolves to its own order line', () => {
  const ids = new Set()
  for (const product of catalog) {
    for (const color of product.attributes[0].options) {
      for (const size of product.attributes[1].options) {
        const v = variationOf(product, size, color)
        assert.ok(Number.isSafeInteger(v.id))
        assert.ok(!ids.has(v.id))
        ids.add(v.id)
        const item = { id: product.id, variationId: v.id, qty: 1, size, color }
        assert.deepEqual(orderLine(item), {
          product_id: product.id, variation_id: v.id, quantity: 1,
          meta_data: [{key: 'Color', value: color}, {key: 'Size', value: size}],
        })
      }
    }
  }
  assert.equal(ids.size, 240)
})
test('Checkout keeps distinct variations of a single hoodie separate', () => {
  const p = catalog.find(p => p.id === 58)
  const lines = [['M','Oat'],['L','Burgundy']].map(([size, color]) => ({
    id: p.id, type: 'variable', synced: true, qty: 1, variationId: variationOf(p, size, color).id,
  }))
  assert.equal(new URL(checkoutLink(lines)).searchParams.get('products'), '294:1,299:1')
  assert.equal(checkoutLink([{...lines[0],variationId:undefined}]), '/cart')
  assert.equal(variationOf(p, 'XXL', 'Oat'), undefined)
})
