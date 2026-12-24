import { customer } from './customer.js'
export function checkoutLink() {
  return '/checkout'
}

export function checkoutDetails(user) {
  const saved = user?.delivery
  return {
    email:user?.email || '', phone:user?.phone || '',
    firstName:saved?.firstName || user?.firstName || '',
    lastName:saved?.lastName || user?.lastName || '',
    address:saved?.address || '', apartment:saved?.apartment || '',
    city:saved?.city || '', state:saved?.state || '', zipCode:saved?.zipCode || '',
    country:'Nigeria',
  }
}

export async function reviewBag(cart, state) {
  const lines = cart.map(({id, variationId, qty}) =>
    ({product_id:id, variation_id:variationId || undefined, quantity:qty}))
  return customer('review', {billing:{state}, line_items:lines})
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
