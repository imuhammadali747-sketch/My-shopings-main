import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-main ds-container">
        <section className="site-footer-brand" aria-label="Yaxshi Niyat haqida">
          <Link className="site-footer-logo" to="/">
            <img src="/kerakli dokument/logo.png" alt="" />
            <span>Yaxshi Niyat<small>Stroy House</small></span>
          </Link>
          <p>Qurilish va ta’mirlash uchun sifatli materiallar, foydali maslahat va ishonchli xizmat.</p>
        </section>
        <nav className="site-footer-links" aria-label="Footer sahifa havolalari">
          <h2>Sahifalar</h2>
          <Link to="/mahsulotlar"><i className="fa-solid fa-box-open" aria-hidden="true" /> Mahsulotlar</Link>
          <Link to="/xizmatlar"><i className="fa-solid fa-screwdriver-wrench" aria-hidden="true" /> Xizmatlar</Link>
          <Link to="/biz-haqimizda"><i className="fa-solid fa-circle-info" aria-hidden="true" /> Biz haqimizda</Link>
          <Link to="/boglanish"><i className="fa-solid fa-address-book" aria-hidden="true" /> Bog‘lanish</Link>
        </nav>
        <section className="site-footer-contact" aria-label="Aloqa ma’lumotlari">
          <h2>Biz bilan bog‘laning</h2>
          <a href="tel:+998911847777"><i className="fa-solid fa-phone" aria-hidden="true" /> +998 91 184 77 77</a>
          <a href="mailto:info@qurilish.uz"><i className="fa-solid fa-envelope" aria-hidden="true" /> info@qurilish.uz</a>
          <Link to="/boglanish#branches"><i className="fa-solid fa-location-dot" aria-hidden="true" /> Namangan shahri · 5 ta filial</Link>
        </section>
        <section className="site-footer-social" aria-label="Ijtimoiy tarmoqlar">
          <h2>Bizni kuzating</h2>
          <a href="https://t.me/yaxshi_niyat_stroy_house" target="_blank" rel="noopener noreferrer"><i className="fa-brands fa-telegram" aria-hidden="true" /> Telegram</a>
          <a href="https://www.instagram.com/yaxshi_niyat_stroy_house/" target="_blank" rel="noopener noreferrer"><i className="fa-brands fa-instagram" aria-hidden="true" /> Instagram</a>
          <a href="https://www.youtube.com/@yaxshiniyatstroyhouse2017" target="_blank" rel="noopener noreferrer"><i className="fa-brands fa-youtube" aria-hidden="true" /> YouTube</a>
        </section>
      </div>
      <div className="site-footer-bottom">
        <p>© 2026 Yaxshi Niyat Stroy House. Barcha huquqlar himoyalangan.</p>
        <a href="#top">Yuqoriga qaytish <i className="fa-solid fa-arrow-up" aria-hidden="true" /></a>
      </div>
    </footer>
  );
}
