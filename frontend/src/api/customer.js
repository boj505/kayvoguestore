const backend = 'https://kayvoguestores.lovestoblog.com'
const pending = new Map()
let connection
let frame
let service

// Only the private backend frame may resolve requests. No credentials travel in URLs.
window.addEventListener('message', event => {
  if (event.origin !== backend || !service || event.source !== service) return
  const {requestId, result, status} = event.data || {}
  const request = pending.get(requestId)
  if (!request) return
  pending.delete(requestId)
  clearTimeout(request.timer)
  if (request.action === 'logout' && !frame) service.close()
  if (result?.success) return request.resolve(result.data)
  if (status === 401 && request.authenticated) window.dispatchEvent(new Event('kv-expired'))
  request.reject(new Error(result?.data?.message || 'Unable to reach the store.'))
})

function connect() {
  if (service?.closed) connection = service = null
  if (connection) return connection
  connection = new Promise((resolve, reject) => {
    const url = backend + '/?kv_customer=1'
    const prompt = document.createElement('dialog')
    prompt.className = 'm-auto rounded-xl p-7 max-w-[min(90vw,380px)] text-stone-900 backdrop:bg-black/50'
    prompt.innerHTML = '<h2 class="text-2xl font-serif">Connect to KayVogue</h2><p class="my-4 text-sm">Your browser needs a separate window to connect to our store. Keep it open and return here to continue.</p><button class="bg-black text-white py-3 px-5">Connect</button><button class="p-3">Cancel</button>'
    let timer
    function cleanup() {
      clearTimeout(timer)
      window.removeEventListener('message', ready)
      prompt.remove()
    }
    function fail() {
      cleanup()
      service?.close()
      frame?.remove()
      service = frame = connection = null
      reject(new Error('Unable to connect. Allow the store window and try again.'))
    }
    function ready(event) {
      if (event.origin !== backend || event.source !== service || event.data?.ready !== 'kv_customer') return
      cleanup()
      resolve()
    }
    window.addEventListener('message', ready)
    frame = document.createElement('iframe')
    frame.hidden = true
    frame.title = 'KayVogue customer service'
    frame.src = url
    document.body.append(frame)
    service = frame.contentWindow
    timer = setTimeout(() => {
      document.body.append(prompt)
      prompt.oncancel = fail
      prompt.lastElementChild.onclick = fail
      prompt.querySelector('button').onclick = () => {
        frame.remove()
        frame = null
        service = window.open(url, '_blank', 'popup,width=410,height=300')
        prompt.remove()
        if (!service) return fail()
        timer = setTimeout(fail, 30000)
      }
      prompt.showModal()
    }, 6500)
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
    pending.set(requestId, {resolve, reject, timer, action, authenticated: !!token})
    service.postMessage({requestId, payload: {...data, action, token}}, backend)
  })
}

window.addEventListener('pagehide', () => {
  if (!frame && service) service.close()
})
