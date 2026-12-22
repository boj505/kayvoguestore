import React from 'react'
import Header from './Header'
import Footer from '../Components/Footer'
import { Outlet, useLocation } from 'react-router-dom'

const Layout = () => {
  const { pathname } = useLocation()
  if (pathname === '/') return <Outlet />
  return (
    <div>
      <Header/>
      <Outlet/>
      <Footer/>

    </div>
  )
}

export default Layout
