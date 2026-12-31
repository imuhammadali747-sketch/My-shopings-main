import { useState } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';

export default function Contact() {
  const [status, setStatus] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setStatus('Yuborilmoqda...');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Xabar yuborilmadi.');
      setStatus(result.message || 'Xabar yuborildi.');
      form.reset();
    } catch (error) {
      setStatus(error.message);
    }
  }

  return (
    <main className="contact-page">
      <div className="matn"><h1>Biz Bilan Bog‘laning</h1><p className="subtitle">Savollaringiz bormi? Biz yordam berishga tayyormiz!</p></div>
      <div className="container ds-container">
        <div className="left">
          <Card><h3>Telefon</h3><p>+998 91 184 77 77</p><p>+998 90 554 79 74</p></Card>
          <Card><h3>Email</h3><p>info@qurilish.uz</p><p>savdo@qurilish.uz</p></Card>
          <Card><h3>Manzil</h3><p>Namangan shahri - 5 ta Filial mavjud</p></Card>
        </div>
        <div className="right">
          <h2>Xabar Yuborish</h2>
          <form id="contact-form" onSubmit={handleSubmit}>
            <label htmlFor="contact-name">Ismingiz</label>
            <Input id="contact-name" type="text" name="name" placeholder="Ismingizni kiriting" required />
            <label htmlFor="contact-email">Email manzilingiz</label>
            <Input id="contact-email" type="email" name="email" autoComplete="email" placeholder="email@example.com" required />
            <label htmlFor="contact-message">Xabaringiz</label>
            <Input as="textarea" id="contact-message" name="message" placeholder="Xabaringizni yozing..." required />
            <Button type="submit">Xabar yuborish</Button>
            <p id="form-status" role="status" aria-live="polite">{status}</p>
          </form>
        </div>
      </div>
      <div className="container ds-container" id="branches" style={{ marginTop: 60, scrollMarginTop: 20 }}>
        <div className="left" style={{ width: '100%', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          {[
            ['1-Fiali', 'Yangi xayot, Monjal', '41.022513,71.565464'],
            ['2-Fiali', 'Samarqand sabxoz, Monjal', '41.072296,71.628699'],
            ['3-Fiali', 'Gaiston, Monjal', '41.100045,71.641985'],
            ['4-Fiali', 'Yuksalish, Monjal', '41.031863,71.548683'],
            ['5-Fiali', 'Axsikent, Monjal', '41.046707,71.611382']
          ].map(([name, address, coordinates]) => (
            <Card style={{ flex: 1, minWidth: 200 }} key={name}>
              <h3>{name}</h3><p>{address}</p>
              <iframe src={`https://www.google.com/maps?q=${coordinates}&output=embed`} width="100%" height="320" style={{ border: 0 }} loading="lazy" title={name} />
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}
