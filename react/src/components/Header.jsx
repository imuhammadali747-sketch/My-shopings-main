import { Link, NavLink, useNavigate } from 'react-router-dom';
import SearchBar from './SearchBar';

export default function Header() {
  const navigate = useNavigate();

  function handleSearch(event) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get('q') || '').trim();
    navigate(query ? `/mahsulotlar?q=${encodeURIComponent(query)}` : '/mahsulotlar');
  }

  return (
    <header>
      <div className="market-utility">
        <div className="market-utility-inner">
          <button className="market-location" type="button">
            <i className="fa-solid fa-location-dot" aria-hidden="true" />
            Toshkent shahri, Toshkent
            <i className="fa-solid fa-chevron-down market-location-chevron" aria-hidden="true" />
          </button>
          <Link className="market-utility-pickup" to="/topshirish-punktlari">Topshirish punktlari</Link>
          <div className="market-utility-actions">
            <Link className="market-utility-seller" to="/boglanish">Sotuvchi bo‘lish</Link>
            <Link className="market-utility-open" to="/topshirish-punktlari">Topshirish punktini ochish</Link>
            <span className="market-utility-divider">Savol-javob</span>
            <span className="market-utility-orders">Buyurtmalarim</span>
            <button className="language-switcher" type="button" aria-label="Tanlangan til: O‘zbekcha">
              <span aria-hidden="true">🇺🇿</span>
              <span>O‘zbekcha</span>
              <i className="fa-solid fa-chevron-down" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <nav className="market-nav">
        <Link className="brand-group" to="/" aria-label="Yaxshi Niyat bosh sahifa">
          <img src="/kerakli dokument/logo.png" alt="" />
          <h1>Yaxshi Niyat</h1>
        </Link>

        <ul className="nav-menu" id="navMenu">
          <li><NavLink to="/">Bosh sahifa</NavLink></li>
          <li><NavLink to="/mahsulotlar">Mahsulotlar</NavLink></li>
          <li><NavLink to="/xizmatlar"><i className="fa-solid fa-screwdriver-wrench" aria-hidden="true" /> <span>Xizmatlar</span></NavLink></li>
          <li><NavLink to="/biz-haqimizda">Biz haqimizda</NavLink></li>
          <li className="boglanishlar"><NavLink to="/boglanish">Bog‘lanish</NavLink></li>
        </ul>

        <div className="header-actions">
          <button className="header-icon theme-toggle" type="button" aria-label="Qorong‘i rejimni yoqish" aria-pressed="false" title="Qorong‘i rejimni yoqish">
            <svg className="theme-icon theme-icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.5 8.5 0 1 0 20.2 15.4Z" /></svg>
            <svg className="theme-icon theme-icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>
          </button>
          <button className="header-icon header-search-toggle" type="button" aria-label="Qidiruvni ochish" aria-expanded="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
          </button>
          <SearchBar className="header-search-form" action="/mahsulotlar" method="get" onSubmit={handleSearch}>
            <input type="search" name="q" placeholder="Mahsulot qidiring..." aria-label="Mahsulot qidiring" autoComplete="off" aria-autocomplete="list" aria-controls="header-search-suggestions" aria-expanded="false" />
            <button className="header-search-submit" type="submit" aria-label="Mahsulot qidirish">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
            </button>
            <div className="search-suggestions" id="header-search-suggestions" role="listbox" hidden />
          </SearchBar>
          <Link className="header-catalog-button" to="/mahsulotlar"><i className="fa-regular fa-rectangle-list" aria-hidden="true" /><span>Katalog</span></Link>
          <button className="header-icon header-cart" type="button" aria-label="Savat">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L22 8H6" /><circle cx="10" cy="20" r="1.2" /><circle cx="18" cy="20" r="1.2" /></svg>
            <span className="cart-count" hidden>0</span>
          </button>
          <button className="header-icon header-notifications" type="button" aria-label="Bildirishnomalar">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></svg>
          </button>
          <button className="user-account" type="button" aria-label="Foydalanuvchi menyusini ochish" aria-haspopup="dialog" aria-expanded="false">
            <svg className="user-account-avatar" viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="18" />
              <circle className="avatar-head" cx="20" cy="15" r="6" />
              <path className="avatar-body" d="M9 32c1.7-6.1 5.5-9 11-9s9.3 2.9 11 9" />
            </svg>
            <svg className="user-account-chevron" viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1 5 5 5-5" /></svg>
          </button>
          <Link className="header-contact" to="/boglanish">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5 9.5 3l2.1 5-2 1.7a15 15 0 0 0 4.7 4.7l1.7-2 5 2.1-.5 2.9a2 2 0 0 1-2.2 1.6A17.5 17.5 0 0 1 3.8 5.7a2 2 0 0 1 2.8-2.2Z" /></svg>
            <span>Bog‘lanish</span>
          </Link>
          <div className="hamburger" id="hamburger" aria-label="Menyuni ochish"><span /><span /><span /></div>
        </div>
      </nav>
    </header>
  );
}
