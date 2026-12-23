export const swatches = {
  Charcoal: '#49494b', Rosewood: '#a86570', Sand: '#bfa181', Ivory: '#f6f0e4',
  Sage: '#99ad9e', Midnight: '#18191b', Chalk: '#f4f1e7', Navy: '#182644',
  Coral: '#ec584b', Caramel: '#ad693e', 'Steel Blue': '#42627b', Stone: '#c4b9a6',
  Fuchsia: '#d63478', White: '#fff', 'Washed Black': '#39393b', Toffee: '#875434',
  Graphite: '#656466', Olive: '#888769', Cream: '#f4ebd4', Onyx: '#242327',
  Black: '#080809', Oat: '#d8c8aa', Burgundy: '#752136', Forest: '#1c503b',
}
export const colorsOf = item => item.attributes?.find(a => /colou?r/i.test(a.name))?.options || []
export const sizesOf = item => item.attributes?.find(a => /size/i.test(a.name))?.options || []
export const productPath = (item, color) => '/product/' + item.id + (color ? '?color=' + encodeURIComponent(color) : '')

const variants = import.meta.glob('../assets/variants/*.jpg', { eager: true, import: 'default' })
export function colorImage(item, color) {
  if (!color) return undefined
  return variants['../assets/variants/' + item.id + '-' + color.toLowerCase() + '.jpg']
}
