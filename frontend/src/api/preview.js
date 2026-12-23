import rows from './preview.json'
const photos = import.meta.glob('../assets/{hd17,sw6,jg13,hd3,sw17,hd5,jg8,sw22,jg14,hd8,sw20,hd7,sw12,jg11,hd18,sw23,hd13,jg15,sw15,hd2}.jpg', { eager: true, import: 'default' })
export const previews = rows.map(({file, ...item}) => ({
  ...item, images: [{src: photos['../assets/' + file]}], preview: true, synced: true,
  type: 'variable', stock_status: item.variations.some(v => v.available) ? 'instock' : 'outofstock', status: 'publish', rating_count: 0, average_rating: '0'
}))
export function selectCatalog(products, q, groups = false) {
  const categories = new Map()
  if (groups) {
    for (const item of products) {
      for (const c of item.categories || []) {
        categories.set(c.id, {...c, image: c.image || categories.get(c.id)?.image || item.images?.[0], count: (categories.get(c.id)?.count || 0) + 1})
      }
    }
  }
  const matches = (list, id) => String(list).split(',').includes(String(id))
  const items = groups ? [...categories.values()] : products
  const filtered = items.filter(p => {
    if (q.include && !matches(q.include,p.id)) return false
    if (q.exclude && matches(q.exclude,p.id)) return false
    if (q.slug && q.slug !== p.slug) return false
    if (q.search && ![p.name,...(p.categories || []).map(c => c.name)].join(' ').toLowerCase().includes(q.search.toLowerCase())) return false
    if (groups) return true
    if (q.category && !p.categories.some(c => matches(q.category,c.id) || q.category === c.slug)) return false
    if (q.stock_status && q.stock_status !== p.stock_status) return false
    if (q.featured && !p.featured) return false
    if (q.on_sale && !p.on_sale) return false
    return (!q.min_price || +p.price >= +q.min_price) && (!q.max_price || +p.price <= +q.max_price)
  })
  if (groups) filtered.sort((a,b) => q.orderby === 'count' ? b.count-a.count : a.name.localeCompare(b.name))
  if (q.orderby === 'popularity') filtered.sort((a,b) => b.total_sales-a.total_sales)
  if (q.orderby === 'price') filtered.sort((a,b) => (q.order === 'asc' ? 1 : -1) * (a.price-b.price))
  const limit = Number(q.per_page) || 10
  const offset = ((q.page || 1)-1)*limit
  return filtered.slice(offset, offset + limit)
}
