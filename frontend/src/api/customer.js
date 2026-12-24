// WooCommerce runs on the storefront origin. The browser manages the HttpOnly session.
export async function customer(action, data = {}, signedIn = false) {
  const response = await fetch('/index.php?kv_customer=1', {
    method:'POST', credentials:'same-origin', redirect:'error', cache:'no-store',
    headers:{'Content-Type':'application/json','X-KV-Request':'1'},
    body:JSON.stringify({...data, action, signedIn:Boolean(signedIn)}),
    signal:AbortSignal.timeout(45000)
  }).catch(() => null)
  const result = response && await response.json().catch(() => null)
  if (response?.status === 401 && signedIn) window.dispatchEvent(new Event('kv-expired'))
  if (!response?.ok || !result?.success) {
    throw new Error(result?.data?.message || (action === 'submit'
      ? 'We could not confirm your order. Check your orders or contact us before retrying.'
      : 'Could not connect to KayVogue. Please retry.'))
  }
  return result.data
}
