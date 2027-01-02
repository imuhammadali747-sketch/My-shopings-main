import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import SectionTitle from '../components/SectionTitle';

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState('Mahsulotlar yuklanmoqda...');
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || '');
  const [selectedUnit, setSelectedUnit] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch('/api/products', { signal: controller.signal })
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
        if (error.name === 'AbortError') return;
        console.error('Mahsulotlar yuklanmadi:', error);
        if (active) setStatus('Mahsulotlarni yuklab bo‘lmadi.');
      });

    return () => {
      active = false;
      controller.abort();
      window.dispatchEvent(new Event('site:products-unmounted'));
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(new Event('site:products-rendered'));
  }, [products]);

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
    setSelectedCategory(searchParams.get('category') || '');
  }, [searchParams]);

  useEffect(() => {
    const accountView = searchParams.get('accountView');
    if (accountView !== 'cart' && accountView !== 'favorites') return undefined;

    let active = true;
    const openAccountView = () => {
      if (!active) return;
      window.dispatchEvent(new CustomEvent(
        accountView === 'cart' ? 'site:open-cart' : 'site:open-favorites'
      ));
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('accountView');
      setSearchParams(nextParams, { replace: true });
    };

    if (document.querySelector('.cart-dialog')) {
      openAccountView();
    } else {
      window.addEventListener('site:storefront-ready', openAccountView, { once: true });
    }

    return () => {
      active = false;
      window.removeEventListener('site:storefront-ready', openAccountView);
    };
  }, [searchParams, setSearchParams]);

  const categories = useMemo(() => [...new Set(
    products.map((product) => String(product.category || '').trim()).filter(Boolean)
  )].sort((left, right) => left.localeCompare(right, 'uz')), [products]);
  const units = useMemo(() => [...new Set(
    products.map((product) => String(product.unit || '').trim()).filter(Boolean)
  )].sort((left, right) => left.localeCompare(right, 'uz')), [products]);

  const visibleProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return products.filter((product) =>
      !normalized ||
      `${product.name} ${product.category}`.toLowerCase().includes(normalized)
    ).filter((product) =>
      (!selectedCategory || String(product.category || '') === selectedCategory) &&
      (!selectedUnit || String(product.unit || '') === selectedUnit)
    );
  }, [products, query, selectedCategory, selectedUnit]);
  const activeFilterCount = Number(Boolean(selectedCategory)) + Number(Boolean(selectedUnit));
  const hasActiveFilters = Boolean(query.trim() || activeFilterCount);

  return (
    <main>
      <section className="products">
        <SectionTitle
          title="Bizning Mahsulotlar"
          description="Yuqori sifatli qurilish materiallarini eng yaxshi narxlarda"
          descriptionClassName="sub"
        />
        <div className="catalog-backend-controls">
          <p id="product-catalog-status" role="status" aria-live="polite">{status}</p>
        </div>
        <div className="search-box">
          <span className="search-icon">🔎</span>
          <input type="text" id="productSearch" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mahsulot qidiring..." />
          <button
            className="product-filter-toggle"
            id="product-filter-toggle"
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="product-filter-panel"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            Filtrlar <span id="product-filter-count" hidden={!activeFilterCount}>{activeFilterCount}</span>
          </button>
          <div className="product-filter-panel" id="product-filter-panel" hidden={!filtersOpen}>
            <label htmlFor="product-category-filter">
              Kategoriya
              <select id="product-category-filter" value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
                <option value="">Barcha kategoriyalar</option>
                {categories.map((category) => <option value={category} key={category}>{category}</option>)}
              </select>
            </label>
            <label htmlFor="product-unit-filter">
              O‘lchov birligi
              <select id="product-unit-filter" value={selectedUnit} onChange={(event) => setSelectedUnit(event.target.value)}>
                <option value="">Barcha birliklar</option>
                {units.map((unit) => <option value={unit} key={unit}>{unit}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="product-active-filters" id="product-active-filters" aria-label="Tanlangan filtrlar">
          {selectedCategory && (
            <button className="product-active-filter" type="button" onClick={() => setSelectedCategory('')}>
              {selectedCategory} <span aria-hidden="true">×</span>
            </button>
          )}
          {selectedUnit && (
            <button className="product-active-filter" type="button" onClick={() => setSelectedUnit('')}>
              {selectedUnit} <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
        <p className="search-results-title" id="search-results-title" aria-live="polite">
          {hasActiveFilters ? `${visibleProducts.length} ta mahsulot topildi.` : ''}
        </p>
        <div className="product-grid">
          {visibleProducts.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
        {status === '' && visibleProducts.length === 0 && (
          <p className="catalog-empty-state" role="status">Mos mahsulot topilmadi.</p>
        )}
      </section>
    </main>
  );
}
