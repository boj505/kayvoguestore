const store = 'https://kayvoguestores.lovestoblog.com'

// Let WooCommerce verify stock, options, prices and payments in its own browser session.
export function checkoutLink(items) {
  if (!items.length || !items.every(item => item.synced && Number.isSafeInteger(item.id) && Number.isSafeInteger(item.qty) && item.qty > 0)) return '/checkout'
  const totals = new Map()
  for (const item of items) {
    const id = item.variationId || item.id
    if (!Number.isSafeInteger(id) || (item.type === 'variable' && !item.variationId)) return '/cart'
    totals.set(id, (totals.get(id) || 0) + item.qty)
  }
  return store + '/checkout-link/?products=' + [...totals].map(([id, qty]) => id + ':' + qty).join(',')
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
