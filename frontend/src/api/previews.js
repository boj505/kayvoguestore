import hoodie from '../assets/hd2.jpg'
import crew from '../assets/sw15.jpg'
import pants from '../assets/jg15.jpg'
import zip from '../assets/hd13.jpg'
import sage from '../assets/sw23.jpg'
import black from '../assets/hd18.jpg'
import cream from '../assets/jg11.jpg'
import navy from '../assets/sw12.jpg'

export const previews = [
  ['Washed charcoal hoodie', 'Hoodies', 18500, hoodie],
  ['Rosewood sweatshirt', 'Sweatshirts', 14000, crew],
  ['Sand wide-leg joggers', 'Joggers', 16500, pants],
  ['Ivory pullover hoodie', 'Hoodies', 18000, zip],
  ['Sage crewneck', 'Sweatshirts', 12500, sage],
  ['Midnight oversized hoodie', 'Hoodies', 19500, black],
  ['Chalk straight-leg joggers', 'Joggers', 15000, cream],
  ['Navy classic crewneck', 'Sweatshirts', 13500, navy],
].map(([name, category, price, src], index) => ({
  id: 'preview-' + index, name, price, categories: [{ name: category }], images: [{ src }], preview: true,
}))
