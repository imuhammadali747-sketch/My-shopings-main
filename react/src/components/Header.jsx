import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

export default function Header() {
  const [categoryImages, setCategoryImages] = useState({});

  useEffect(() => {
    let active = true;
    fetch('/api/categories')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Kategoriyalar yuklanmadi.');
        }
        if (active && result.categoryImages && typeof result.categoryImages === 'object') {
          setCategoryImages(result.categoryImages);
        }
      })
      .catch((error) => {
        console.error('Kategoriya stiker rasmlari yuklanmadi:', error);
      });

    return () => {
      active = false;
    };
  }, []);

  const categories = [
    { label: 'Yangi yil chegirmalari', to: '/', imageCategory: 'Chegirmalar', sticker: '🎁' },
    { label: '−80% gacha', query: 'arzon', imageCategory: 'Chegirmalar', sticker: '🏷️' },
    { label: 'Sement', query: 'sement', imageCategory: 'Sement', sticker: '🧱' },
    { label: 'G‘isht', query: 'g‘isht', imageCategory: 'G‘isht', sticker: '🧱' },
    { label: 'Metall buyumlar', query: 'metall', imageCategory: 'Metall buyumlar', sticker: '⚙️' },
    { label: 'Qurilish asboblari', query: 'asbob', imageCategory: 'Qurilish asboblari', sticker: '🔧' },
    { label: 'Bo‘yoqlar', query: 'bo‘yoq', imageCategory: 'Bo‘yoqlar', sticker: '🎨' },
    { label: 'Santexnika', query: 'santexnika', imageCategory: 'Santexnika', sticker: '🚿' }
  ];

  return (
    <header>
      <nav className="uzum-header">
        <div className="uzum-utility">
          <div className="uzum-utility-inner">
            <button className="uzum-location" type="button"><span aria-hidden="true">◎</span> Namangan <span aria-hidden="true">⌄</span></button>
            <NavLink to="/boglanish">Topshirish punktlari</NavLink>
            <div className="uzum-utility-actions">
              <Link to="/boglanish">Sotuvchi bo‘lish</Link>
              <Link to="/boglanish">Topshirish punktini ochish</Link>
              <span className="uzum-utility-divider">Savol-javob</span>
              <span>Buyurtmalarim</span>
              <button className="uzum-language" type="button"><span className="uzum-language-dot">🇺🇿</span> O‘zbekcha</button>
            </div>
          </div>
        </div>

        <div className="uzum-main">
          <Link className="uzum-brand" to="/" aria-label="Yaxshi Niyat bosh sahifa">
            <img src="/kerakli dokument/logo.png" alt="" />
            <span>yaxshi<em>niyat</em></span>
          </Link>

          <Link className="uzum-catalog" to="/mahsulotlar">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8h10M7 12h10M7 16h6" /></svg>
            <span>Katalog</span>
          </Link>

          <form className="uzum-search" action="/mahsulotlar" method="get" role="search">
            <input type="search" name="q" placeholder="Mahsulot va turkumlar izlash" aria-label="Mahsulot va turkumlar izlash" />
            <button type="submit" aria-label="Qidirish">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
            </button>
          </form>

          <div className="uzum-actions">
            <button className="uzum-action uzum-account user-account" type="button" aria-label="Foydalanuvchi menyusi" aria-haspopup="dialog" aria-expanded="false">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1.2-4.2 3.7-6.2 7.5-6.2s6.3 2 7.5 6.2" /></svg>
              <span>Kirish</span>
            </button>
            <button className="uzum-action" type="button" aria-label="Saralanganlar">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
              <span>Saralangan</span>
            </button>
            <button className="header-icon theme-toggle uzum-theme" type="button" aria-label="Qorong‘i rejimni yoqish" aria-pressed="false" title="Qorong‘i rejimni yoqish">
              <svg className="theme-icon theme-icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.5 8.5 0 1 0 20.2 15.4Z" /></svg>
              <svg className="theme-icon theme-icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>
            </button>
            <button className="uzum-action header-cart" type="button" aria-label="Savat">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L22 8H6" /><circle cx="10" cy="20" r="1.2" /><circle cx="18" cy="20" r="1.2" /></svg>
              <span>Savat</span>
              <span className="cart-count" hidden>0</span>
            </button>
          </div>
          <div className="hamburger" id="hamburger" aria-label="Menyuni ochish"><span /><span /><span /></div>
        </div>

        <div className="uzum-categories">
          {categories.map((category) => (
            <NavLink
              key={category.label}
              to={category.to || `/mahsulotlar?q=${encodeURIComponent(category.query)}`}
              end={category.to === '/'}
              className="uzum-category-link"
            >
              {categoryImages[category.imageCategory]
                ? <img className="uzum-category-sticker" src={categoryImages[category.imageCategory]} alt="" />
                : <span className="uzum-category-sticker-fallback" aria-hidden="true">{category.sticker}</span>}
              <span>{category.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </header>
  );
}
