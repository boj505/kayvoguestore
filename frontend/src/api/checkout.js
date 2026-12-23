const store = 'https://kayvoguestores.lovestoblog.com'

// Let WooCommerce verify stock, options, prices and payments in its own browser session.
export function checkoutLink(items) {
  if (!items.length || !items.every(item => item.synced && Number.isSafeInteger(item.id) && Number.isSafeInteger(item.qty) && item.qty > 0)) return '/checkout'
  const totals = new Map()
  for (const item of items) totals.set(item.id, (totals.get(item.id) || 0) + item.qty)
  return store + '/checkout-link/?products=' + [...totals].map(([id, qty]) => id + ':' + qty).join(',')
}

export function optionsLink(item) {
  return item.synced && item.type !== 'simple' && Number.isSafeInteger(item.id)
    ? store + '/?post_type=product&p=' + item.id
    : null
}
