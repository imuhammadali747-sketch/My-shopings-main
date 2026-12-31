export default function About() {
  return (
    <main>
      <section className="about">
        <div className="about-container ds-container">
          <div className="about-img">
            <img src="/kerakli dokument/ctroitelno-montazhnye-raboty.jpg" alt="Qurilish sohasi" />
          </div>
          <div className="about-text">
            <h2>Biz Haqimizda</h2>
            <p>Qurilish Mollari kompaniyasi 2017 yildan beri qurilish sohasida faoliyat yuritadi. Biz yuqori sifatli qurilish materiallarini eng qulay narxlarda taqdim etamiz.</p>
            <p>Bizda sement, santexnik, metal profillar, kabel, bo‘yoq mahsulotlari va boshqa barcha qurilish mollari keng assortimentda mavjud. Har bir mijozga professional maslahat beramiz.</p>
            <div className="about-list">
              {['10 yillik tajriba', 'Keng assortiment', 'Sertifikatlangan materiallar', 'Professional maslahat', 'Qulay narxlar', 'Tezkor yetkazib berish'].map((item) => (
                <div key={item}>✅ {item}</div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="reviews-section" aria-labelledby="reviews-title">
        <div className="reviews-heading"><p>Mijozlarimizning fikrlari</p><h2 id="reviews-title">Biz haqimizda nima deyishadi?</h2></div>
        <div className="reviews-marquee">
          <div className="reviews-track">
            {['Jamoa juda professional va ishini vaqtida bajaradi.', 'Mahsulotlar sifati yaxshi, narxlar tushunarli.', 'Xodimlar juda muloyim va savollarga tez javob berishdi.', 'Keng assortiment va qulay xizmat.'].map((text, index) => (
              <article className="review-card" key={text}>
                <div className="review-stars" aria-label="5 yulduzdan 5">★★★★★</div>
                <p>“{text}”</p>
                <div className="review-author"><span>{['JK', 'DA', 'AT', 'HM'][index]}</span><div><strong>{['Jasur Karimov', 'Dilnoza Ahmedova', 'Aziz Tursunov', 'Hasanboy Murodov'][index]}</strong><small>Mijoz</small></div></div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
