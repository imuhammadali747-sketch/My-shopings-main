const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('routes product detail URLs before the homepage fallback', function () {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    const productRouteIndex = config.rewrites.findIndex(route => route.source === '/product/:productId');
    const fallbackRouteIndex = config.rewrites.findIndex(route =>
        route.source === '/(.*)' && route.destination === '/index.html');

    assert.notEqual(productRouteIndex, -1, 'Expected a product detail rewrite');
    assert.ok(productRouteIndex < fallbackRouteIndex, 'Product rewrite must precede the homepage fallback');
    assert.equal(config.rewrites[productRouteIndex].destination, '/product.html');
});

test('uses stable product IDs in product detail links', function () {
    const storefront = fs.readFileSync(path.join(root, 'storefront.js'), 'utf8');

    assert.match(storefront, /detailLink\.href = getProductDetailUrl\(card\.dataset\.productId\);/);
});

test('includes category and unit filters below the product search', function () {
    const catalog = fs.readFileSync(path.join(root, 'Mahsulotlar', 'mahsulotlar.html'), 'utf8');

    assert.match(catalog, /id="product-filter-toggle"/);
    assert.match(catalog, /id="product-category-filter"/);
    assert.match(catalog, /id="product-unit-filter"/);
    assert.match(catalog, /id="product-active-filters"/);
    assert.match(catalog, /api\/units/);
});

test('local product saves also use configured Firestore', function () {
    const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

    assert.match(
        server,
        /async function saveProductToFirestore\(product\) \{\s*try \{\s*const firestore = await getVercelFirestore\(\);/
    );
    assert.match(server, /if \(isVercelRuntime\) \{\s*const firestore = await getVercelFirestore\(\);/);
    assert.match(server, /order: Number\.isInteger\(product\.order\) \? product\.order : 0/);
});

test('includes product images in the static build', function () {
    execFileSync(process.execPath, [path.join(root, 'scripts', 'build-vercel.js')], {
        cwd: root
    });

    const products = JSON.parse(fs.readFileSync(path.join(root, 'db.json'), 'utf8')).products;
    const imagePaths = [...new Set(products
        .map(product => product.imageUrl)
        .filter(imageUrl => typeof imageUrl === 'string' && imageUrl.startsWith('/uploads/'))
        .map(imageUrl => path.join(root, 'public', imageUrl.slice(1))))];

    assert.ok(imagePaths.length > 0, 'Expected product image URLs in db.json');
    for (const imagePath of imagePaths) {
        assert.ok(fs.existsSync(imagePath), `Built image not found: ${imagePath}`);
        assert.ok(fs.statSync(imagePath).size > 0, `Built image is empty: ${imagePath}`);
    }
});
