export function checkoutLink() {
  return '/checkout'
}

export async function reviewBag(cart, state) {
  const lines = cart.map(({id, variationId, qty}) =>
    ({product_id:id, variation_id:variationId || undefined, quantity:qty}))
  const response = await fetch('/api/checkout-review', {
    method:'POST', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(20000),
    headers:{'Content-Type':'application/json'}, body:JSON.stringify({lines,state})
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(result?.items)) {
    throw new Error(result?.message || 'Unable to check your bag. Please retry.')
  }
  return result
}

export function optionsLink(item) {
  return item.type === 'variable' ? '/product/' + item.id : null
}

export function variationOf(product, size, color) {
  return product?.variations?.find(v => v.size === size && v.color === color)
}

export function orderLine(item) {
  return {
    product_id: item.id, quantity: item.qty,
    ...(item.variationId ? {variation_id: item.variationId, meta_data: [
      {key: 'Color', value: item.color}, {key: 'Size', value: item.size},
    ]} : {}),
  }
}
