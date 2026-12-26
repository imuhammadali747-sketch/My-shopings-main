import { Link, NavLink } from 'react-router-dom';

export default function Header() {
  return (
    <header>
      <nav>
        <div className="brand-group">
          <Link to="/">
            <img src="/kerakli dokument/logo.png" alt="Yaxshi Niyat logo" />
            <h1>Yaxshi Niyat</h1>
          </Link>
        </div>
        <ul className="nav-menu" id="navMenu">
          <li><NavLink to="/" end>Bosh sahifa</NavLink></li>
          <li><NavLink to="/mahsulotlar">Mahsulotlar</NavLink></li>
          <li><NavLink to="/xizmatlar"><i className="fa-solid fa-screwdriver-wrench" aria-hidden="true" /> Xizmatlar</NavLink></li>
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
          <form className="header-search-form" action="/mahsulotlar" method="get" role="search">
            <input type="search" name="q" placeholder="Mahsulot qidiring..." aria-label="Mahsulot qidiring" autoComplete="off" aria-autocomplete="list" aria-controls="header-search-suggestions" aria-expanded="false" />
            <button className="header-search-submit" type="submit" aria-label="Mahsulot qidirish">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
            </button>
            <div className="search-suggestions" id="header-search-suggestions" role="listbox" hidden />
          </form>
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
