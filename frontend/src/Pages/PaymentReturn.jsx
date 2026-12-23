import {useState,useEffect,useRef} from 'react'
import {Link} from 'react-router-dom'
import {customer} from '../api/customer'
import {orderLine} from '../api/checkout'
import {useCart} from '../context/CartContext'

export default function PaymentReturn() {
  const {cart,clearCart} = useCart()
  const [status,setStatus] = useState('checking')
  const started = useRef(false)
  async function verify() {
    setStatus('checking')
    const reference = new URLSearchParams(window.location.search).get('reference')
    try {
      if (!/^kv-\d+-[A-Za-z0-9]{32}$/.test(reference)) throw new Error()
      const {paid} = await customer('verify',{reference})
      if (!paid) return setStatus('pending')
      setStatus('paid')
      const prior = JSON.parse(sessionStorage.getItem('kv_payment') || 'null')
      if (prior?.reference === reference) {
        if (prior.signature === JSON.stringify(cart.map(orderLine))) clearCart()
        sessionStorage.removeItem('kv_payment')
      }
    } catch {setStatus('pending')}
  }
  useEffect(()=>{
    if (!started.current) {
      started.current = true
      verify()
    }
  },[])
  return <main className="min-h-screen grid place-items-center px-6 bg-stone-50">
    <section className="max-w-md space-y-6">
      <p className="tracking-widest text-sm uppercase">KayVogue · Paystack</p>
      <h1 role="status" className="text-4xl tracking-tight">{status==='checking'?'Checking payment…':status==='paid'?'Payment confirmed':'Awaiting confirmation'}</h1>
      {status==='paid' && <p>Track your order in your dashboard. If you checked out as a guest, check your email for your account link.</p>}
      {status==='pending' && <><p>We couldn’t confirm your payment yet. If you’ve been charged, please don’t pay again. Check your email or contact us with your payment reference.</p>
        <button className="underline" onClick={verify}>Check again</button> <Link to="/contact" className="underline">Contact us</Link></>}
      <Link to="/profile" className="block bg-black text-white text-center p-4">View dashboard</Link>
    </section>
  </main>
}
