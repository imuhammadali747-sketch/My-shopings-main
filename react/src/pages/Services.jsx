import Card from '../components/Card';
import SectionTitle from '../components/SectionTitle';

const services = [
  ['🚚', 'Yetkazib Berish Xizmati', 'Yetkazib berish xizmati pullik, buyurtma hajmiga qarab narx belgilanadi'],
  ['🛡️', 'Sifat Kafolati', 'Barcha qurilish mollariga sertifikat va kafolat'],
  ['🎧', 'Professional Maslahat', 'Mutaxassislardan bepul maslahat oling'],
  ['💳', 'Qulay To‘lov', 'Naqd, terminal va click orqali to‘lov'],
  ['⏰', 'Tezkor Xizmat', 'Buyurtmalar bir kunda tayyor bo‘ladi'],
  ['🏅', 'Yuqori Sifat', 'Faqat original va sertifikatlangan materiallar']
];

export default function Services() {
  return (
    <main>
      <section className="why">
        <SectionTitle
          title="Nega Bizni Tanlashadi?"
          description="Mijozlarimizga eng yaxshi xizmat va tajribani taqdim etish bizning ustuvorligimiz"
          descriptionClassName="subtitle"
        />
        <div className="cards ds-container">
          {services.map(([icon, title, description]) => (
            <Card key={title}>
              <div className="icon">{icon}</div>
              <h3>{title}</h3>
              <p>{description}</p>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
