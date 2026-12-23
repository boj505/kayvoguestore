export function checkoutLink() {
  return '/checkout'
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
