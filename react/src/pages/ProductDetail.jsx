import { useParams } from 'react-router-dom';

export default function ProductDetail() {
  const { productId } = useParams();
  return (
    <iframe
      title="Mahsulot tafsilotlari"
      src={`/product.html?productId=${encodeURIComponent(productId || '')}`}
      style={{ width: '100%', height: '100vh', border: 0, display: 'block' }}
    />
  );
}
