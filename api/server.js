const express = require('express')
const axios = require('axios')
const cors = require('cors')
const dotenv = require('dotenv')
const https = require('https')
const path = require('path')

const app = express()

const envPath = path.resolve(__dirname, '.env')
dotenv.config({ path: envPath })

const {
  WC_URL,
  WC_KEY,
  WC_SECRET,
  WC_SKIP_TLS_VERIFY,
  WP_URL,
  WP_USER,
  WP_APP_PASSWORD,
  ALLOWED_ORIGIN,
  PORT = 3000,
} = process.env

const skipTlsVerify = process.env.NODE_ENV === 'production' ? 'false' : (WC_SKIP_TLS_VERIFY ?? 'false')

const BASE_URL = WC_URL?.replace(/\/$/, '')
const WP_BASE_URL = WP_URL?.replace(/\/$/, '')
const auth = {
  username: WC_KEY || '',
  password: WC_SECRET || '',
}

if (!BASE_URL || !auth.username || !auth.password) {
  console.warn(
    'Warning: WooCommerce env vars are missing. Add WC_URL, WC_KEY, WC_SECRET to api/.env.'
  )
}

if (!WP_BASE_URL || !WP_APP_PASSWORD) {
  console.warn(
    'Warning: WordPress env vars are missing. Add WP_URL, WP_APP_PASSWORD to api/.env for password reset functionality.'
  )
}

if (!WP_USER) {
  console.warn(
    'Warning: WP_USER is not configured. Set the WordPress admin username for the application password in api/.env.'
  )
}

const axiosOptions = {
  auth,
  timeout: 10000,
  maxRedirects: 0,
  headers: { 'Content-Type': 'application/json' },
  httpsAgent: new https.Agent({ rejectUnauthorized: skipTlsVerify.toLowerCase() !== 'true' }),
}

console.log('WooCommerce proxy config: skip TLS verify =', WC_SKIP_TLS_VERIFY)
console.log('WordPress auth configured:', !!WP_BASE_URL)

const storefront = 'https://kayvoguestore.vercel.app'
// Older Render deployments still have the plural hostname in their environment.
const configuredOrigin = ALLOWED_ORIGIN?.trim().replace(/\/+$/, '')
const allowedOrigins = [
  storefront,
  ...(configuredOrigin && configuredOrigin !== 'https://kayvoguestores.vercel.app' ? [configuredOrigin] : []),
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:5175',
  'http://127.0.0.1:5175',
]

app.use((req, res, next) => {
  const origin = req.get('Origin')
  if (origin && !allowedOrigins.includes(origin)) return res.status(403).json({ message: 'Origin not allowed' })
  next()
})
app.use(cors({ origin: allowedOrigins, exposedHeaders: ['X-Catalog-Source'] }))

// Only the digest is public. The random publishing token stays in the private WordPress package.
require('./catalog')(app, '190e3ea459ccb43ba9f74fbc10c15b975d6c528a4654b6826c51fb82c33566b5', 'https://kayvoguestores.lovestoblog.com')
app.get('/health', (req, res) => res.json({ status: 'ok' }))

// Customer and order operations are authenticated by the WordPress plugin.
const woo = axios.create(axiosOptions)
woo.interceptors.response.use(response => {
  const data = response.data
  if (!data || typeof data !== 'object') {
    const blocked = typeof data === 'string' && data.includes('/aes.js')
    const error = new Error('Invalid response from WooCommerce')
    error.response = {
      status: 502,
      data: {
        code: blocked ? 'wc_browser_verification' : 'wc_invalid_response',
        message: blocked ? 'The store host requires browser verification.' : error.message,
      },
    }
    throw error
  }
  return response
})

const handleProxy = async (req, res, pathSuffix) => {
  if (!BASE_URL) {
    return res.status(500).json({ error: 'WooCommerce base URL is not configured.' })
  }

  try {
    const url = `${BASE_URL}${pathSuffix}`
    const response = await woo.get(url, {
      params: req.query,
    })
    res.status(response.status).json(response.data)
  } catch (error) {
    const status = error.response?.status || 500
    const data = error.response?.data || { message: error.message }
    res.status(status).json(data)
  }
}
app.get('/api/products', async (req, res) => {
  if (!BASE_URL) {
    return res.status(500).json({ error: 'WooCommerce base URL is not configured.' })
  }

  try {
    const { search, ...rest } = req.query

    /* Normal product search first */
    const response = await woo.get(`${BASE_URL}/products`, {
      params: {
        ...rest,
        ...(search ? { search } : {}),
      },
    })

    let products = response.data

    /* If no results, try category slug search */
    if (search && Array.isArray(products) && products.length === 0) {
      const catRes = await woo.get(`${BASE_URL}/products/categories`, {
        params: {
          search,
          per_page: 20,
        },
      })

      const categories = catRes.data

      if (categories.length > 0) {
        const categoryIds = categories.map((cat) => cat.id).join(',')

        const secondRes = await woo.get(`${BASE_URL}/products`, {
          params: {
            ...rest,
            category: categoryIds,
          },
        })

        products = secondRes.data
      }
    }

    if (!Array.isArray(products)) {
      return res.status(502).json({ error: 'WooCommerce returned an invalid catalog response.' })
    }
    res.json(products)
  } catch (error) {
    const status = error.response?.status || 500
    const data = error.response?.data || { message: error.message }
    res.status(status).json(data)
  }
})
app.get('/api/products/categories', async (req, res) => handleProxy(req, res, '/products/categories'))
app.get('/api/products/:id', async (req, res) => handleProxy(req, res, `/products/${req.params.id}`))

app.get('/api/proxy-image', async (req, res) => {
  const { src } = req.query

  if (!src) {
    return res.status(400).json({ error: 'Missing src query parameter.' })
  }

  let imageUrl
  try {
    imageUrl = new URL(src)
  } catch (err) {
    return res.status(400).json({ error: 'Invalid image URL.' })
  }

  const baseOrigin = new URL(BASE_URL).origin
  if (imageUrl.origin !== baseOrigin) {
    return res.status(403).json({ error: 'Image host not allowed.' })
  }

  try {
    const response = await axios.get(imageUrl.href, {
      timeout: 10000,
      maxRedirects: 0,
      responseType: 'stream',
    })

    if (!response.headers['content-type']?.startsWith('image/')) {
      response.data.destroy()
      return res.status(502).json({ message: 'Store image unavailable.' })
    }
    res.setHeader('content-type', response.headers['content-type'] || 'application/octet-stream')
    if (response.headers['cache-control']) {
      res.setHeader('cache-control', response.headers['cache-control'])
    }

    response.data.pipe(res)
  } catch (error) {
    const status = error.response?.status || 500
    const data = error.response?.data || { message: error.message }
    res.status(status).json(data)
  }
})

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`WooCommerce proxy running on http://localhost:${PORT}`)
  })
}
module.exports = app
