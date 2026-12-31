import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import Input from '../components/Input';

export default function Home() {
  const [messageStatus, setMessageStatus] = useState('');
  const [messageStatusType, setMessageStatusType] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  async function handleMessageSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setIsSendingMessage(true);
    setMessageStatus('Xabar yuborilmoqda...');
    setMessageStatusType('');

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.get('name'),
          email: formData.get('email'),
          message: formData.get('message'),
          source: 'homepage'
        })
      });
      const responseText = await response.text();
      let result;
      try {
        result = JSON.parse(responseText);
      } catch {
        throw new Error(`Serverdan to‘g‘ri javob kelmadi (HTTP ${response.status}).`);
      }
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Xabar yuborilmadi.');
      }
      const deliveredToHomepageChat = result.telegramResults?.some((entry) =>
        (entry.destination === 'homepage' || entry.destination === 'group') && entry.sent
      );
      if (!deliveredToHomepageChat) {
        throw new Error('Xabar qabul qilindi, ammo Telegram guruhiga yuborilmadi.');
      }

      form.reset();
      setMessageStatus('Xabaringiz Telegram guruhiga yuborildi.');
      setMessageStatusType('is-success');
    } catch (error) {
      console.error('Bosh sahifa xabari yuborilmadi:', error);
      setMessageStatus(error.message || 'Xabar yuborilmadi. Keyinroq qayta urinib ko‘ring.');
      setMessageStatusType('is-error');
    } finally {
      setIsSendingMessage(false);
    }
  }

  return (
    <main id="top">
      <section className="hero">
        <div className="left">
          <h1>Qurilish <br />Mollari <span>Eng Yaxshi</span><br /><span>Narxlarda</span></h1>
          <p>Har qanday qurilish loyihalari uchun yuqori sifatli materiallar. Sement, g‘isht, metall profillar va boshqa barcha qurilish mollari bir joyda!</p>
          <div className="buttons">
            <Link to="/mahsulotlar" className="btn-orange">Mahsulotlarni Ko‘rish →</Link>
            <Link to="/boglanish" className="btn-white">Biz Bilan Bog‘lanish</Link>
          </div>
          <div className="stats">
            <div><h3>500+</h3><span>Mijozlar</span></div>
            <div><h3>200+</h3><span>Mahsulotlar</span></div>
            <div><h3>10+</h3><span>Yil Tajriba</span></div>
          </div>
        </div>
        <div className="hero-character">
          <video autoPlay muted loop playsInline preload="metadata" aria-label="Salom berayotgan 3D qurilish qahramoni">
            <source src="/kerakli dokument/construction-worker-wave.mp4" type="video/mp4" />
          </video>
        </div>
      </section>

      <div id="home-promotions">
        <section className="brand-promo-section" aria-labelledby="brand-promo-title">
          <div className="brand-promo-image">
            <img src="/kerakli dokument/yasin-sement-old.png" alt="Yasin Sement 50 kg qopi" loading="lazy" />
          </div>
          <div className="brand-promo-copy">
            <p className="brand-promo-label">Hamkor brend · Tavsiya</p>
            <h2 id="brand-promo-title">Yasin Sement</h2>
            <p>Mustahkam qurilish uchun sifatli sement. Yasin Sement mahsulotlarini ko‘rib chiqing.</p>
            <Link className="brand-promo-link" to="/mahsulotlar">Mahsulotlarni ko‘rish <span aria-hidden="true">→</span></Link>
          </div>
        </section>
      </div>

      <section className="global-message-section" aria-labelledby="global-message-title">
        <video className="global-message-background" autoPlay muted loop playsInline preload="metadata" aria-hidden="true" tabIndex="-1">
          <source src="/kerakli dokument/waterfront-drone-background.mp4" type="video/mp4" />
        </video>
        <div className="global-message-copy">
          <p className="global-message-eyebrow">Biz bilan bog‘laning</p>
          <h2 id="global-message-title">Har qanday mavzuda xabar yozing</h2>
          <p>Mahsulotlar, xizmatlar yoki boshqa savollaringizni yuboring. Xabaringizni admin ko‘rib chiqadi.</p>
        </div>
        <form className="global-message-form" id="global-message-form" data-react-managed="true" onSubmit={handleMessageSubmit}>
          <label>Ismingiz<Input type="text" name="name" maxLength="100" autoComplete="name" required /></label>
          <label>Email<Input type="email" name="email" maxLength="254" autoComplete="email" required /></label>
          <label>Xabar<Input as="textarea" name="message" rows="5" maxLength="2000" required placeholder="Xabaringizni yozing..." /></label>
          <Button type="submit" className="btn-orange" disabled={isSendingMessage}>Xabar yuborish</Button>
          <p className={`global-message-status ${messageStatusType}`.trim()} id="global-message-status" role="status" aria-live="polite">{messageStatus}</p>
        </form>
      </section>

      <section className="pro-plans-section" aria-labelledby="pro-plans-title">
        <div className="pro-plans-heading">
          <h2 id="pro-plans-title">YAXSHI NIYAT PRO</h2>
          <p id="pro-plans-description">O‘zingizga mos tarifni tanlang va maxsus chegirmalardan foydalaning.</p>
        </div>
        <div className="pro-plans-grid" id="pro-plans-grid" />
      </section>
    </main>
  );
}
