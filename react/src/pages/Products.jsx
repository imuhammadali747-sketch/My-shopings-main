import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

let modelViewerPromise;

function loadModelViewer() {
  if (!modelViewerPromise) {
    modelViewerPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.1.0/dist/model-viewer.min.js';
      script.onload = resolve;
      script.onerror = () => {
        modelViewerPromise = undefined;
        reject(new Error('3D model viewer could not be loaded.'));
      };
      document.body.appendChild(script);
    });
  }
  return modelViewerPromise;
}

function formatPrice(value) {
  return `${new Intl.NumberFormat('uz-UZ').format(Number(value) || 0)} so‘m`;
}

export default function Products() {
  const [searchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState('Mahsulotlar yuklanmoqda...');
  const [query, setQuery] = useState(searchParams.get('q') || '');

  useEffect(() => {
    let active = true;
    fetch('/api/products')
      .then(async (response) => {
        if (!response.ok) throw new Error(`Backend javobi: ${response.status}`);
        return response.json();
      })
      .then((result) => {
        if (!Array.isArray(result.products)) throw new Error('Backend mahsulotlar ro‘yxatini yubormadi.');
        if (active) {
          setProducts(result.products.filter((product) => product.active !== false));
          setStatus('');
        }
      })
      .catch((error) => {
        console.error('Mahsulotlar yuklanmadi:', error);
        if (active) setStatus('Mahsulotlarni yuklab bo‘lmadi.');
      });

    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/storefront.js';
    document.body.appendChild(script);
    loadModelViewer().catch((error) => {
      console.error(error);
      setStatus('3D modelni yuklab bo‘lmadi.');
    });

    return () => {
      active = false;
      script.remove();
    };
  }, []);

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
  }, [searchParams]);

  const visibleProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return products.filter((product) =>
      !normalized ||
      `${product.name} ${product.category}`.toLowerCase().includes(normalized)
    );
  }, [products, query]);

  return (
    <main>
      <section className="products">
        <h2>Bizning Mahsulotlar</h2>
        <p className="sub">Yuqori sifatli qurilish materiallarini eng yaxshi narxlarda</p>
        <div className="visual-card">
          <div className="visual-picker">
            <label className="product-select-control" htmlFor="visual-product-select">
              <span>Mahsulot tanlang</span>
              <select id="visual-product-select" defaultValue="yaxshi-niyat-m500-3d">
                <option value="">Mahsulot tanlang</option>
                <option value="yaxshi-niyat-m500-3d">Yaxshi Niyat Sement M-500 · 3D</option>
              </select>
            </label>
          </div>
          <div className="visual-inner" id="product-view">
            <model-viewer
              id="product-3d-model"
              src="/Yaxshi-Niyat-sement-M500.glb"
              alt="Yaxshi Niyat Portland Cement M-500 50 kg qopining 3D modeli"
              camera-controls
              camera-orbit="0deg 90deg 5m"
              camera-target="0m 1m 0m"
              touch-action="none"
              environment-image="neutral"
              shadow-intensity="1"
              exposure="1.1"
            />
          </div>
        </div>
        <div className="catalog-backend-controls">
          <p id="product-catalog-status" role="status" aria-live="polite">{status}</p>
        </div>
        <div className="search-box">
          <span className="search-icon">🔎</span>
          <input type="text" id="productSearch" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mahsulot qidiring..." />
        </div>
        <div className="product-grid">
          {visibleProducts.map((product) => (
            <Link
              key={product.id}
              className="product-card"
              data-product-id={product.id}
              data-product-display-id={String(product.displayId || product.id)}
              data-product-price={String(product.price)}
              data-product-unit={product.unit || 'dona'}
              data-product-category={product.category || 'Umumiy'}
              to={`/product/${encodeURIComponent(product.id)}`}
            >
              <img src={product.imageUrl || product.image || ''} alt={product.name || 'Mahsulot'} loading="lazy" />
              {product.badge && <div className="badge">{product.badge}</div>}
              <div className="p-info">
                <span className="cat">{product.category || ''}</span>
                <h3>{product.name || 'Mahsulot'}</h3>
                <div className="price">{formatPrice(product.price)} <small>/{product.unit || 'dona'}</small></div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
