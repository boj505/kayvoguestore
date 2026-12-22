import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchProducts } from '../api/Woocommerce'
import { previews } from '../api/previews'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/useWishlist'
import { useAuth } from '../context/AuthContext'
import campaign from '../assets/campaign.png'
import './Home.css'

const paths = {
  search: 'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  heart: 'M12 21 3.6 12.5C-2 6.5 6-1 12 6c6-7 14 0.5 8.4 6.5Z',
  bag: 'M4 7h16l1 14H3ZM8 9V6a4 4 0 0 1 8 0v3',
  arrow: 'M2 12h19m-6-6 6 6-6 6',
  menu: 'M2 8h20M2 16h20',
  close: 'M5 5l14 14M19 5 5 19',
  account: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 8 0 0 1 16 0',
}

function Icon({ name, filled }) {
  return <svg width="23" height="23" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

const price = item => item.price === '' ? 'Price on request' : '₦' + Number(item.price).toLocaleString('en-NG')

export default function Home() {
  const { cartCount } = useCart()
  const { user } = useAuth()
  const { items, toggleWishlist, isWishlisted } = useWishlist()
  const [catalog, setCatalog] = useState(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [saved, setSaved] = useState(false)
  const [selected, setSelected] = useState(null)
  const [menu, setMenu] = useState(false)
  const [retry, setRetry] = useState(0)
  const dialog = useRef(null)
  const search = useRef(null)

  useEffect(() => {
    let active = true
    fetchProducts({ per_page: 12, orderby: 'date', order: 'desc', stock_status: 'instock' }, { force: true })
      .then(data => {
        if (data.some(p => !p.permalink || new URL(p.permalink).hostname !== 'kayvoguestores.lovestoblog.com')) {
          throw new Error('Unexpected product source')
        }
        if (active) setCatalog(data)
      })
      .catch(() => { if (active) setCatalog([]) })
    return () => { active = false }
  }, [retry])

  const live = catalog?.length > 0
  const collection = saved ? items : live ? catalog : previews
  const categories = ['All', ...new Set(collection.flatMap(p => p.categories?.map(c => c.name) || []))]
  const results = collection.filter(p =>
    (category === 'All' || p.categories?.some(c => c.name === category)) &&
    [p.name, ...p.categories?.map(c => c.name) || []].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  )
  function browse(showSaved = false) {
    setMenu(false)
    setSaved(showSaved)
    setQuery('')
    setCategory('All')
    document.getElementById('arrivals').scrollIntoView({ behavior: 'smooth' })
  }
  const account = user ? '/profile' : '/login'
  return <div className="kv">
    <header>
      <button className="kv-menu" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name={menu ? 'close' : 'menu'} /></button>
      <nav className={menu ? 'open' : ''}>
        <button onClick={() => browse()}>New in</button>
        {live ? <Link to="/shop">Shop all</Link> : <button onClick={() => { browse(); search.current.focus({ preventScroll: true }) }}>Browse</button>}
        <Link to="/about">Our story</Link>
        <Link className="kv-menu" to={account}>Account</Link>
      </nav>
      <Link className="kv-logo" to="/">KayVogue</Link>
      <div className="kv-actions">
        <button aria-label="Search arrivals" onClick={() => { browse(); search.current.focus({ preventScroll: true }) }}><Icon name="search" /></button>
        <Link className="kv-account" aria-label="Account" to={account}><Icon name="account" /></Link>
        <button aria-label="Saved pieces" onClick={() => browse(true)}><Icon name="heart" filled={saved} /></button>
        <Link aria-label={'Bag, ' + cartCount + ' items'} to="/cart"><Icon name="bag" />{cartCount > 0 && cartCount}</Link>
      </div>
    </header>
    <main>
      <section className="kv-hero">
        <img src={campaign} alt="Vintage brown leather jacket styled with denim and gold hoops" fetchPriority="high" />
        <div>
          <p className="kv-label">Curated thrift</p>
          <h1>Secondhand.<br/><em>First choice.</em></h1>
          <button className="kv-cta" onClick={() => browse()}>Shop new arrivals <Icon name="arrow" /></button>
        </div>
      </section>
      <section id="arrivals">
        <div className="kv-heading">
          <h2>{saved ? 'Saved pieces' : 'New arrivals'}</h2>
          {saved ? <button onClick={() => browse()}>Back to arrivals</button> : live && <Link to="/shop?sort=newest">Shop all <Icon name="arrow" /></Link>}
        </div>
        <div className="kv-tools">
          <div>{categories.map(c => <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}</div>
          <label><Icon name="search"/><input ref={search} type="search" placeholder={saved ? 'Search saved pieces' : 'Search arrivals'} aria-label="Search pieces" value={query} onChange={e => setQuery(e.target.value)} /></label>
        </div>
        {!live && !saved && <p className="kv-notice" role="status">Collection preview · Sample prices only. {catalog === null ? 'Checking availability…' : <>Live stock unavailable. <button onClick={() => { setCatalog(null); setRetry(retry + 1) }}>Retry</button></>}</p>}
        <div className="kv-grid">
          {results.map(item => {
            const content = <><div><img loading="lazy" src={item.images?.[0]?.src || item.image} alt="" /></div><h3>{item.name}</h3><p>{price(item)}</p></>
            return <article key={item.id}>
              {item.preview ? <button onClick={() => { setSelected(item); dialog.current.showModal() }}>{content}</button> : <Link to={'/product/' + item.id}>{content}</Link>}
              {!item.preview && <button className="kv-save" aria-label={'Save ' + item.name} aria-pressed={isWishlisted(item.id)} onClick={() => toggleWishlist(item)}><Icon name="heart" filled={isWishlisted(item.id)} /></button>}
            </article>
          })}
        </div>
        {!results.length && <p>{saved && !items.length ? 'No saved pieces yet.' : 'No matching pieces.'} <button className="underline" onClick={() => browse()}>See all arrivals</button></p>}
      </section>
    </main>
    <footer><Link className="kv-logo" to="/">KayVogue</Link><Link to="/about">Our story</Link><Link to="/faqs">FAQs</Link><Link to="/contact">Contact</Link></footer>
    <dialog ref={dialog} aria-label="Collection preview" onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
      {selected && <div><button aria-label="Close preview" onClick={() => dialog.current.close()}><Icon name="close"/></button>
        <img src={selected.images[0].src} alt={selected.name}/><h3>{selected.name}</h3><p>{price(selected)} · Sample price</p><p>Preview only. Unavailable for purchase.</p></div>}
    </dialog>
  </div>
}
