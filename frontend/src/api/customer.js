const backend = 'https://kayvoguestores.lovestoblog.com'
const pending = new Map()
let connection
let frame

// Only the private backend frame may resolve requests. No credentials travel in URLs.
window.addEventListener('message', event => {
  if (event.origin !== backend || !frame || event.source !== frame.contentWindow) return
  const {requestId, result, status} = event.data || {}
  const request = pending.get(requestId)
  if (!request) return
  pending.delete(requestId)
  clearTimeout(request.timer)
  if (result?.success) return request.resolve(result.data)
  if (status === 401 && request.authenticated) window.dispatchEvent(new Event('kv-expired'))
  request.reject(new Error(result?.data?.message || 'Unable to reach the store.'))
})

function connect() {
  if (connection) return connection
  connection = new Promise((resolve, reject) => {
    frame = document.createElement('iframe')
    frame.hidden = true
    frame.title = 'KayVogue customer service'
    const ready = event => {
      if (event.origin !== backend || event.source !== frame.contentWindow || event.data?.ready !== 'kv_customer') return
      window.removeEventListener('message', ready)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      window.removeEventListener('message', ready)
      frame.remove()
      frame = connection = null
      reject(new Error('Unable to connect to customer services. Please retry.'))
    }, 20000)
    window.addEventListener('message', ready)
    frame.src = backend + '/?kv_customer=1'
    document.body.append(frame)
  })
  return connection
}

export async function customer(action, data = {}, token = null) {
  await connect()
  const requestId = crypto.randomUUID()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(requestId)
      reject(new Error(action === 'submit' ? 'Check your order history before retrying.' : 'Store response timed out. Please retry.'))
    }, 45000)
    pending.set(requestId, {resolve, reject, timer, authenticated: !!token})
    frame.contentWindow.postMessage({requestId, payload: {...data, action, token}}, backend)
  })
}
