import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import './Product3D.css';

let modelViewerPromise;

function loadModelViewer() {
  if (!modelViewerPromise) {
    modelViewerPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.1.0/dist/model-viewer.min.js';
      script.onload = resolve;
      script.onerror = () => {
        modelViewerPromise = undefined;
        reject(new Error('3D model viewer could not be loaded.'));
      };
      document.body.appendChild(script);
    });
  }
  return modelViewerPromise;
}

function resolveAssetUrl(url) {
  if (!url) return '';
  try {
    return new URL(url, window.location.origin).href;
  } catch {
    return '';
  }
}

function formatPrice(value) {
  return `${new Intl.NumberFormat('uz-UZ').format(Number(value) || 0)} so‘m`;
}

export default function Product3D() {
  const { productId } = useParams();
  const [product, setProduct] = useState(null);
  const [pageStatus, setPageStatus] = useState('Mahsulot yuklanmoqda...');
  const [view, setView] = useState('image');
  const [imageSide, setImageSide] = useState('front');
  const [viewerReady, setViewerReady] = useState(false);
  const [viewerStatus, setViewerStatus] = useState('');
  const viewerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setProduct(null);
    setImageSide('front');
    setPageStatus('Mahsulot yuklanmoqda...');

    fetch(`/api/products/${encodeURIComponent(productId || '')}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || `Server javobi: ${response.status}`);
        if (!result.product || String(result.product.id) !== String(productId)) {
          throw new Error('Mahsulot topilmadi.');
        }
        setProduct(result.product);
        setPageStatus('');
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        console.error('3D sahifa mahsuloti yuklanmadi:', error);
        setPageStatus(error.message || 'Mahsulotni yuklab bo‘lmadi.');
      });

    return () => controller.abort();
  }, [productId]);

  const frontImageUrl = useMemo(() => {
    if (!product) return '';
    return resolveAssetUrl(
      product.visualFrontUrl || product.imageUrl || product.image || product.images?.[0]
    );
  }, [product]);
  const backImageUrl = useMemo(() => {
    if (!product) return '';
    const frontImage = product.visualFrontUrl || product.imageUrl || product.image || product.images?.[0];
    const candidates = [
      product.visualBackUrl,
      ...(Array.isArray(product.images) ? product.images : [])
    ];
    const backImage = candidates.find((image) =>
      typeof image === 'string' && image.trim() && image.trim() !== frontImage?.trim()
    );
    return resolveAssetUrl(backImage);
  }, [product]);
  const modelUrl = useMemo(() => resolveAssetUrl(product?.modelUrl), [product]);

  useEffect(() => {
    if (view !== '3d' || !product || !modelUrl) return undefined;
    let active = true;
    setViewerStatus('3D model yuklanmoqda...');

    loadModelViewer()
      .then(() => {
        if (!active) return;
        setViewerReady(true);
        setViewerStatus('');
      })
      .catch((error) => {
        console.error('3D model ko‘ruvchi yuklanmadi:', error);
        if (active) setViewerStatus('3D model ko‘ruvchisini yuklab bo‘lmadi.');
      });

    return () => {
      active = false;
    };
  }, [modelUrl, product, view]);

  useEffect(() => {
    if (view !== '3d' || !viewerReady || !viewerRef.current) return undefined;
    const viewer = viewerRef.current;
    const handleLoad = () => setViewerStatus('');
    const handleError = () => setViewerStatus('3D model yuklanmadi.');
    viewer.addEventListener('load', handleLoad);
    viewer.addEventListener('error', handleError);
    return () => {
      viewer.removeEventListener('load', handleLoad);
      viewer.removeEventListener('error', handleError);
    };
  }, [view, viewerReady]);

  function chooseView(nextView) {
    setView(nextView);
    setViewerStatus('');
  }

  if (!product) {
    return (
      <main className="product-3d-page">
        <p className="product-3d-status" role="status" aria-live="polite">{pageStatus}</p>
      </main>
    );
  }

  return (
    <main className="product-3d-page">
      <div className="product-3d-container">
        <Link className="product-3d-back" to="/mahsulotlar">
          <i className="fa-solid fa-arrow-left" aria-hidden="true" />
          Barcha mahsulotlar
        </Link>

        <header className="product-3d-heading">
          <div>
            <p className="product-3d-eyebrow">Yaxshi Niyat Savdo</p>
            <h1>{product.name || 'Mahsulot'}</h1>
          </div>
          <p className="product-3d-price">{formatPrice(product.price)} <small>/{product.unit || 'dona'}</small></p>
        </header>

        <section className="product-3d-card" aria-label="Mahsulot ko‘rinishi">
          <div className="product-3d-toolbar" role="group" aria-label="Ko‘rinishni tanlang">
            <button
              type="button"
              className={view === 'image' ? 'is-selected' : ''}
              aria-pressed={view === 'image'}
              onClick={() => chooseView('image')}
            >
              <i className="fa-regular fa-image" aria-hidden="true" />
              Rasm
            </button>
            <button
              type="button"
              className={view === '3d' ? 'is-selected' : ''}
              aria-pressed={view === '3d'}
              onClick={() => chooseView('3d')}
            >
              <i className="fa-solid fa-cube" aria-hidden="true" />
              3D
            </button>
          </div>

          <div className="product-3d-stage">
            {view === 'image' && (
              frontImageUrl
                ? <img src={frontImageUrl} alt={product.name || 'Mahsulot rasmi'} />
                : <p className="product-3d-status" role="status">Mahsulot rasmi topilmadi.</p>
            )}
            {view === '3d' && !modelUrl && (
              <>
                <p className="product-3d-status" role="status">3D ko‘rinish topilmadi.</p>
                <div className="product-3d-image-sides" role="group" aria-label="Mahsulot tomonini tanlang">
                  <button
                    type="button"
                    className={imageSide === 'front' ? 'is-selected' : ''}
                    aria-pressed={imageSide === 'front'}
                    disabled={!frontImageUrl}
                    onClick={() => setImageSide('front')}
                  >
                    Old tomoni
                  </button>
                  <button
                    type="button"
                    className={imageSide === 'back' ? 'is-selected' : ''}
                    aria-pressed={imageSide === 'back'}
                    disabled={!backImageUrl}
                    onClick={() => setImageSide('back')}
                  >
                    Orqa tomoni
                  </button>
                </div>
                {(imageSide === 'back' ? backImageUrl : frontImageUrl)
                  ? <img
                      src={imageSide === 'back' ? backImageUrl : frontImageUrl}
                      alt={`${product.name || 'Mahsulot'} — ${imageSide === 'back' ? 'orqa tomoni' : 'old tomoni'}`}
                    />
                  : <p className="product-3d-status" role="status">Mahsulot rasmi topilmadi.</p>
                }
                {!backImageUrl && frontImageUrl && (
                  <p className="product-3d-status" role="status">Orqa tomoni uchun rasm qo‘shilmagan.</p>
                )}
              </>
            )}
            {view === '3d' && modelUrl && (
              viewerReady
                ? <model-viewer
                    ref={viewerRef}
                    src={modelUrl}
                    alt={`${product.name || 'Mahsulot'} 3D modeli`}
                    camera-controls
                    auto-rotate
                    shadow-intensity="1"
                    exposure="1.1"
                    touch-action="pan-y"
                  />
                : <p className="product-3d-status" role="status">{viewerStatus || '3D model tayyorlanmoqda...'}</p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
