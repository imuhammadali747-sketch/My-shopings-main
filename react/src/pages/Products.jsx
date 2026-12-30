import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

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
    script.src = '/storefront.js?v=20261230-3';
    document.body.appendChild(script);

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
