import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkoutLink, variationOf, orderLine, reviewBag } from '../src/api/checkout.js'

test('Payment review stays on the storefront and excludes personal details', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/checkout-review')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.deepEqual(JSON.parse(options.body), {state:'Lagos',lines:[
      {product_id:58,variation_id:294,quantity:1}
    ]})
    return Response.json({items:[],total:17700})
  })
  const result = await reviewBag([{id:58,variationId:294,qty:1,email:'test@example.com'}], 'Lagos')
  assert.equal(result.total,17700)
})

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
  assert.equal(checkoutLink(lines), '/checkout')
  assert.deepEqual(lines.map(i => orderLine(i).variation_id), [294,299])
  assert.equal(variationOf(p, 'XXL', 'Oat'), undefined)
})
