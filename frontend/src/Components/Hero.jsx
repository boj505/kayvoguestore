import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useReducedMotion } from 'motion/react'
import { ArrowBack, ArrowForward, ArrowOutward, Pause, PlayArrow } from '@mui/icons-material'
import street from '../assets/street-edit.png'
import essentials from '../assets/cp4.jpg'
import colour from '../assets/sw22.jpg'

const slides = [
  { image: street, alt: 'Vintage burgundy racer jacket and washed charcoal zip hoodie', tag: 'Curated thrift', title: 'The Street', accent: 'Edit', description: 'Handpicked vintage layers, washed denim and one-off finds for your everyday rotation.', action: 'Shop the drop', to: '/shop?sort=newest' },
  { image: essentials, alt: 'Two models in tonal black hoodies', tag: 'Off duty', title: 'Everyday', accent: 'Essentials', description: 'Roomy hoodies and soft sweats in shades that go with everything.', action: 'Shop hoodies', to: '/category/hoodies' },
  { image: colour, alt: 'Oversized pink sweatshirt', tag: 'Colour stories', title: 'A Pop of', accent: 'Colour', description: 'Bright vintage sweatshirts to wear with your favourite faded jeans.', action: 'Shop sweatshirts', to: '/category/sweatshirts' },
]

export default function Hero() {
  const [index, setIndex] = useState(0)
  const reduced = useReducedMotion()
  const [paused, setPaused] = useState(Boolean(reduced))
  const [visible, setVisible] = useState(true)
  const hero = useRef(null)
  const start = useRef(null)
  const slide = slides[index]
  const go = n => setIndex((n + slides.length) % slides.length)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(hero.current)
    return () => observer.disconnect()
  }, [])

  return (
    <section ref={hero} className="campaign" aria-label="Featured collections" aria-roledescription="carousel"
      onTouchStart={e => { start.current = e.touches[0].clientX }}
      onTouchEnd={e => {
        const distance = start.current - e.changedTouches[0].clientX
        if (Math.abs(distance) > 60) go(index + Math.sign(distance))
      }}>
      {slides.map(({ image, alt }, i) => (
        <img key={image} src={image} alt={alt} aria-hidden={i !== index}
          fetchPriority={i === 0 ? 'high' : 'low'} className={'campaign-frame ' + (index === i ? 'current' : '')} />
      ))}
      <div className="campaign-copy" aria-live={paused ? 'polite' : 'off'}>
        <div key={index}>
          <p className="campaign-label">{slide.tag}</p>
          <h1>{slide.title}<br/><em>{slide.accent}</em></h1>
          <p className="campaign-desc">{slide.description}</p>
        </div>
        <div className="campaign-links">
          <Link to={slide.to}>{slide.action} <ArrowOutward /></Link>
          <a href="#categories">Explore categories</a>
        </div>
      </div>
      <div className="campaign-controls">
        <span>0{index + 1}</span>
        {slides.map(({ tag }, i) => (
          <button className="campaign-track" key={tag} onClick={() => go(i)} aria-label={'Show ' + tag} aria-current={index === i}>
            {index === i && <span style={{ animationPlayState: paused || !visible ? 'paused' : 'running' }}
              onAnimationEnd={() => go(index + 1)} />}
          </button>
        ))}
        <span>0{slides.length}</span>
        <button onClick={() => setPaused(!paused)} aria-label={paused ? 'Play slides' : 'Pause slides'}>{paused ? <PlayArrow/> : <Pause/>}</button>
        <button className="campaign-arrow" onClick={() => go(index - 1)} aria-label="Previous slide"><ArrowBack/></button>
        <button className="campaign-arrow" onClick={() => go(index + 1)} aria-label="Next slide"><ArrowForward/></button>
      </div>
    </section>
  )
}
