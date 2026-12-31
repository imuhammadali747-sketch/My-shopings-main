import { Link, useNavigate } from 'react-router-dom';

function formatPrice(value) {
  return `${new Intl.NumberFormat('uz-UZ').format(Number(value) || 0)} so‘m`;
}

export default function ProductCard({ product }) {
  const navigate = useNavigate();

  function handleCardAction(event) {
    if (!(event.target instanceof Element) || !event.target.closest('.product-3d-button')) return;
    event.preventDefault();
    event.stopPropagation();
    navigate(`/3d/${encodeURIComponent(product.id)}`);
  }

  return (
    <article
      className="product-card"
      data-product-id={product.id}
      data-product-display-id={String(product.displayId || product.id)}
      data-product-price={String(product.price)}
      data-product-unit={product.unit || 'dona'}
      data-product-category={product.category || 'Umumiy'}
      onClickCapture={handleCardAction}
    >
      <Link className="product-card-main" to={`/product/${encodeURIComponent(product.id)}`}>
        <img src={product.imageUrl || product.image || ''} alt={product.name || 'Mahsulot'} loading="lazy" />
        {product.badge && <div className="badge">{product.badge}</div>}
        <div className="p-info">
          <span className="cat">{product.category || ''}</span>
          <h3>{product.name || 'Mahsulot'}</h3>
          <div className="price">{formatPrice(product.price)} <small>/{product.unit || 'dona'}</small></div>
        </div>
      </Link>
    </article>
  );
}
