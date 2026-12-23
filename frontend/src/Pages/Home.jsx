import { MotionConfig, motion as Motion, useReducedMotion } from 'motion/react'
import Hero from '../Components/Hero'
import Categories from '../Components/Categories'
import ProductCarousel from '../Components/ProductCarousel'
import BestSeller from '../Components/BestSeller'
import NewArrivals from '../Components/NewArrivals'
import Features from '../Components/Features'
import Collections from '../Components/Collections'
import ScrollPopup from '../Components/ScrollPopup'
import TextSlider from '../Components/textSlider'
import './Home.css'

function Reveal({ children, ...props }) {
  const reduced = useReducedMotion()
  return <Motion.div {...props}
    initial={reduced ? false : { opacity: 0, y: 28 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '0px 0px -32px' }}
    transition={{ duration: 0.65, ease: [0.2, 0.8, 0.2, 1] }}>
    {children}
  </Motion.div>
}

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <main className="store-home">
        <Hero />
        <Reveal id="categories">
          <Categories maxItems={5} showViewAll viewAllPath="/categories" lookbook />
        </Reveal>
        <Reveal id="new-arrivals"><NewArrivals /></Reveal>
        <BestSeller />
        <TextSlider />
        <Collections />
        <ScrollPopup />
        <Reveal className="home-joggers"><ProductCarousel /></Reveal>
        <Reveal className="home-services"><Features /></Reveal>
      </main>
    </MotionConfig>
  )
}
