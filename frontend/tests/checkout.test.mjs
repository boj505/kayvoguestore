import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkoutLink, checkoutDetails, variationOf, orderLine, reviewBag } from '../src/api/checkout.js'
import { customer } from '../src/api/customer.js'

test('Sign in and order submission use the storefront with no external redirects', async t => {
  const actions = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/index.php?kv_customer=1')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'same-origin')
    actions.push(JSON.parse(options.body).action)
    return Response.json({success:true,data:{id:1}})
  })
  await customer('login', {email:'test@example.com',password:'dummy'})
  await customer('submit', {reference:'offline-test'}, true)
  assert.deepEqual(actions,['login','submit'])
})

test('Delivery details are scoped to the signed-in buyer and can be edited', () => {
  const buyer = {email:'test@example.com', firstName:'Kay', lastName:'Test', phone:'08000000000',
    delivery:{state:'Lagos',city:'Ikeja',address:'1 Test Lane'}}
  const details = checkoutDetails(buyer)
  assert.equal(details.address,'1 Test Lane')
  assert.equal(details.phone,buyer.phone)
  details.address='Another address'
  assert.equal(buyer.delivery.address,'1 Test Lane')
  assert.equal(checkoutDetails(null).address,'')
})

test('Payment review stays on the storefront and excludes personal details', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/index.php?kv_customer=1')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'same-origin')
    assert.deepEqual(JSON.parse(options.body), {action:'review',signedIn:false,billing:{state:'Lagos'},line_items:[
      {product_id:58,variation_id:294,quantity:1}
    ]})
    return Response.json({success:true,data:{items:[],total:17700}})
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
