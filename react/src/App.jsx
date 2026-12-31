import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useEffect, useLayoutEffect, useRef } from 'react';
import Layout from './components/Layout';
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
let storefrontModulePromise;

const legacyRouteTargets = new Map([
  ['/index.html', '/'],
  ['/Mahsulotlar/mahsulotlar.html', '/mahsulotlar'],
  ['/Xizmatlar/xizmatlar.html', '/xizmatlar'],
  ['/Biz haqimizda/bizhaqimizda.html', '/biz-haqimizda'],
  ["/Bog'lanish/bog'lanish.html", '/boglanish'],
  ['/admin.html', '/admin'],
  ['/topshirish-punktlari.html', '/topshirish-punktlari']
]);

function resolveSpaDestination(value) {
  let url;
  try {
    url = new URL(value, window.location.origin);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }

  let target = legacyRouteTargets.get(pathname);
  if (pathname === '/product.html') {
    const productId = url.searchParams.get('productId');
    if (!productId) return null;
    target = `/product/${encodeURIComponent(productId)}`;
    url.searchParams.delete('productId');
  } else if (!target && (
    pathname === '/' ||
    ['/mahsulotlar', '/xizmatlar', '/biz-haqimizda', '/boglanish', '/admin', '/topshirish-punktlari'].includes(pathname) ||
    /^\/(?:product|3d)\/[A-Za-z0-9_-]+$/.test(pathname)
  )) {
    target = pathname;
  }

  if (!target) return null;
  return `${target}${url.search}${url.hash}`;
}

function loadStorefrontModule() {
  if (!storefrontModulePromise) {
    storefrontModulePromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = '/storefront.js';
      script.onload = resolve;
      script.onerror = () => {
        storefrontModulePromise = undefined;
        reject(new Error('Storefront module could not be loaded.'));
      };
      document.body.appendChild(script);
    });
  }
  return storefrontModulePromise;
}

function SpaNavigationBridge() {
  const navigate = useNavigate();

  useEffect(() => {
    function navigateTo(value) {
      const destination = resolveSpaDestination(value);
      if (destination) navigate(destination);
      return Boolean(destination);
    }

    function handleClick(event) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
      const destination = resolveSpaDestination(anchor.href);
      if (!destination) return;
      event.preventDefault();
      navigate(destination);
    }

    function handleSpaNavigate(event) {
      if (navigateTo(event.detail?.to)) event.preventDefault();
    }

    function handleMessage(event) {
      if (event.origin !== window.location.origin || event.data?.type !== 'site:spa-navigate') return;
      navigateTo(event.data.to);
    }

    document.addEventListener('click', handleClick);
    window.addEventListener('site:spa-navigate', handleSpaNavigate);
    window.addEventListener('message', handleMessage);
    return () => {
      document.removeEventListener('click', handleClick);
      window.removeEventListener('site:spa-navigate', handleSpaNavigate);
      window.removeEventListener('message', handleMessage);
    };
  }, [navigate]);

  return null;
}

function LegacyRedirect({ to }) {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search, hash: location.hash }} replace />;
}

function ScrollRestoration() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map());

  useLayoutEffect(() => {
    if (location.hash) {
      let id = location.hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        id = location.hash.slice(1);
      }
      document.getElementById(id)?.scrollIntoView();
      return;
    }
    const savedPosition = positions.current.get(location.key);
    window.scrollTo(0, navigationType === 'POP' ? savedPosition || 0 : 0);
  }, [location.key, navigationType]);

  useEffect(() => {
    const savePosition = () => positions.current.set(location.key, window.scrollY);
    window.addEventListener('scroll', savePosition, { passive: true });
    return () => window.removeEventListener('scroll', savePosition);
  }, [location.key]);

  return null;
}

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
    Promise.all([...scripts.map(loadLegacyScript), loadStorefrontModule()]).then(() => {
      if (active && !legacyDomReadyDispatched) {
        legacyDomReadyDispatched = true;
        document.dispatchEvent(new Event('DOMContentLoaded'));
      }
      if (active) window.dispatchEvent(new Event('site:storefront-ready'));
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
  const isLegacyFrame = location.pathname === '/admin' ||
    location.pathname === '/topshirish-punktlari' ||
    location.pathname.startsWith('/product/');
  useLegacyScripts(!isLegacyFrame);

  useEffect(() => {
    window.dispatchEvent(new Event('site:route-changed'));
  }, [location.pathname, location.search]);

  return (
    <>
      <SpaNavigationBridge />
      <ScrollRestoration />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/mahsulotlar" element={<Products />} />
          <Route path="/xizmatlar" element={<Services />} />
          <Route path="/biz-haqimizda" element={<About />} />
          <Route path="/boglanish" element={<Contact />} />
          <Route path="/3d/:productId" element={<Product3D />} />
        </Route>
        <Route path="/admin" element={<Admin />} />
        <Route path="/product/:productId" element={<ProductDetail />} />
        <Route path="/topshirish-punktlari" element={
          <iframe
            title="Topshirish punktlari"
            src="/topshirish-punktlari.html"
            style={{ width: '100%', height: '100vh', border: 0, display: 'block' }}
          />
        } />
        <Route path="/index.html" element={<LegacyRedirect to="/" />} />
        <Route path="/Mahsulotlar/mahsulotlar.html" element={<LegacyRedirect to="/mahsulotlar" />} />
        <Route path="/Xizmatlar/xizmatlar.html" element={<LegacyRedirect to="/xizmatlar" />} />
        <Route path="/Biz haqimizda/bizhaqimizda.html" element={<LegacyRedirect to="/biz-haqimizda" />} />
        <Route path="/Bog'lanish/bog'lanish.html" element={<LegacyRedirect to="/boglanish" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
