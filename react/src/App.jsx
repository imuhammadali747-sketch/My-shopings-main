import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './pages/Home';
import Products from './pages/Products';
import Services from './pages/Services';
import About from './pages/About';
import Contact from './pages/Contact';
import Admin from './pages/Admin';
import ProductDetail from './pages/ProductDetail';
import Product3D from './pages/Product3D';

const legacyScriptPromises = new Map();
let legacyDomReadyDispatched = false;

function loadLegacyScript(src) {
  if (!legacyScriptPromises.has(src)) {
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => {
        legacyScriptPromises.delete(src);
        reject(new Error(`Legacy script could not be loaded: ${src}`));
      };
      document.body.appendChild(script);
    });
    legacyScriptPromises.set(src, promise);
  }
  return legacyScriptPromises.get(src);
}

function useLegacyScripts(enabled) {
  const location = useLocation();

  useEffect(() => {
    if (!enabled) return undefined;
    const scripts = [
      '/menu.js',
      '/nav-search.js',
      '/nav-account.js',
      '/dark-mode.js'
    ];

    let active = true;
    Promise.all(scripts.map(loadLegacyScript)).then(() => {
      if (active && !legacyDomReadyDispatched) {
        legacyDomReadyDispatched = true;
        document.dispatchEvent(new Event('DOMContentLoaded'));
      }
    }).catch((error) => {
      console.error('Legacy navigation scripts could not be loaded:', error);
    });

    return () => {
      active = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    const script = document.createElement('script');
    script.src = '/scroll-reveal.js';
    script.defer = true;
    document.body.appendChild(script);
    return () => {
      script.remove();
    };
  }, [enabled, location.pathname]);
}

export default function App() {
  const location = useLocation();
  const isLegacyFrame = location.pathname === '/admin' || location.pathname.startsWith('/product/');
  useLegacyScripts(!isLegacyFrame);

  return (
    <>
      {!isLegacyFrame && <Header />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/mahsulotlar" element={<Products />} />
        <Route path="/xizmatlar" element={<Services />} />
        <Route path="/biz-haqimizda" element={<About />} />
        <Route path="/boglanish" element={<Contact />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/product/:productId" element={<ProductDetail />} />
        <Route path="/3d/:productId" element={<Product3D />} />
        <Route path="/index.html" element={<Navigate to="/" replace />} />
        <Route path="/Mahsulotlar/mahsulotlar.html" element={<Navigate to="/mahsulotlar" replace />} />
        <Route path="/Xizmatlar/xizmatlar.html" element={<Navigate to="/xizmatlar" replace />} />
        <Route path="/Biz haqimizda/bizhaqimizda.html" element={<Navigate to="/biz-haqimizda" replace />} />
        <Route path="/Bog'lanish/bog'lanish.html" element={<Navigate to="/boglanish" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!isLegacyFrame && <Footer />}
    </>
  );
}
