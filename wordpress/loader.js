// This file is served by WordPress. A failed release download falls back
// to the copy installed with this plugin, without navigating the shopper.
(async function () {
  const boot = document.currentScript.dataset
  const cdn = 'https://kayvoguestore.vercel.app/'
  const load = (file, css) => new Promise((resolve, reject) => {
    const el = document.createElement(css ? 'link' : 'script')
    if (css) {
      el.rel = 'stylesheet'
      el.href = file.url
    } else {
      el.type = 'module'
      el.src = file.url
    }
    if (file.integrity) {
      el.crossOrigin = 'anonymous'
      el.integrity = file.integrity
    }
    el.onload = () => resolve(el)
    el.onerror = () => { el.remove(); reject(new Error('Release unavailable')) }
    document.head.append(el)
  })
  const asset = (data, ext) => {
    if (!/^assets\/[\w.-]+$/.test(data.file) || !data.file.endsWith('.'+ext) ||
        !/^sha384-[a-zA-Z0-9+/]{64}$/.test(data.integrity)) throw new Error('Invalid release')
    return {url:cdn+data.file, integrity:data.integrity}
  }
  let sheet
  try {
    const res = await fetch(cdn+'assets/kayvogue.json', {
      cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(5000)
    })
    if (!res.ok) throw new Error('Release unavailable')
    const release = await res.json()
    if (release.version !== 1) throw new Error('Update the storefront plugin')
    const js = asset(release.js,'js')
    sheet = await load(asset(release.css,'css'),true)
    await load(js,false)
  } catch {
    sheet?.remove()
    await load({url:boot.css},true)
    await load({url:boot.js},false)
  }
})().catch(() => {
  document.getElementById('root').textContent = 'KayVogue could not load. Please refresh the page.'
})
