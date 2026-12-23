const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const crypto = require('node:crypto')
const register = require('./catalog')

test('only authenticated public product snapshots can replace the catalog', async t => {
  const app = express()
  const token = 'Bearer ' + crypto.randomBytes(32).toString('hex')
  const site = 'https://store.example'
  register(app, crypto.createHash('sha256').update(token).digest('hex'), site)
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(() => server.close())
  const call = (path, options) => fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, options)
  const category = { id: 9, name: 'Hoodies', slug: 'hoodies' }
  const product = { id: 42, status: 'publish', name: 'Olive layer', categories: [category], price: '14500',
    images: [{ mime: 'image/jpeg', bytes: Buffer.from('test photo').toString('base64') }] }
  const push = (products, authorization = token) => call('catalog-sync', {
    method: 'POST', headers: { authorization, 'Content-Type':'application/json' },
    body: JSON.stringify({ site, products })
  })
  assert.equal((await call('products')).status, 404)
  assert.equal((await push([product], 'wrong')).status, 403)
  assert.equal((await push([product])).status, 200)
  assert.equal((await push([{ ...product, status: 'draft' }])).status, 400)
  assert.equal((await (await call('products/categories?slug=hoodies')).json())[0].count, 1)
  assert.equal((await (await call('products?category=9&search=olive')).json()).length, 1)
  assert.equal((await (await call('products?min_price=15000')).json()).length, 0)
  const row = await (await call('products/42')).json()
  assert.equal(row.synced, true)
  assert.equal(row.images[0].bytes, undefined)
  assert.equal(await (await call(row.images[0].src.slice(5))).text(), 'test photo')
  assert.equal((await push([])).status, 200)
  assert.equal((await call('products/42')).status, 404)
})

test('the production origin is accepted even with the legacy Render setting', async t => {
  process.env.ALLOWED_ORIGIN = 'https://kayvoguestores.vercel.app'
  const app = require('./server')
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(() => server.close())
  const check = origin => fetch('http://127.0.0.1:' + server.address().port + '/api/products', {
    method:'OPTIONS', headers: { origin, 'Access-Control-Request-Method':'GET' }
  })
  const origin = 'https://kayvoguestore.vercel.app'
  const result = await check(origin)
  assert.equal(result.status, 204)
  assert.equal(result.headers.get('access-control-allow-origin'), origin)
  assert.equal((await check(process.env.ALLOWED_ORIGIN)).status, 403)
  assert.equal((await check('https://unrelated.example')).status, 403)
})
