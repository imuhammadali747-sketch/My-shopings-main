const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('routes product detail URLs into the React app before the homepage fallback', function () {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    const productRouteIndex = config.rewrites.findIndex(route => route.source === '/product/:productId');
    const fallbackRouteIndex = config.rewrites.findIndex(route =>
        route.source === '/(.*)' && route.destination === '/index.html');

    assert.notEqual(productRouteIndex, -1, 'Expected a product detail rewrite');
    assert.ok(productRouteIndex < fallbackRouteIndex, 'Product rewrite must precede the homepage fallback');
    assert.equal(config.rewrites[productRouteIndex].destination, '/index.html');
});

test('serves direct product detail routes through the React app on Netlify', function () {
    const config = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');

    assert.match(
        config,
        /\[\[redirects\]\]\s*from\s*=\s*"\/product\/\*"\s*to\s*=\s*"\/index\.html"\s*status\s*=\s*200/
    );
});

test('serves direct 3D viewer routes through the React app on Netlify', function () {
    const config = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');

    assert.match(
        config,
        /\[\[redirects\]\]\s*from\s*=\s*"\/3d\/\*"\s*to\s*=\s*"\/index\.html"\s*status\s*=\s*200/
    );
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

test('supports uploading category stickers and rendering them in the storefront header', function () {
    const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    const admin = fs.readFileSync(path.join(root, 'admin.js'), 'utf8');
    const header = fs.readFileSync(path.join(root, 'react', 'src', 'components', 'Header.jsx'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'nav.css'), 'utf8');

    assert.match(server, /app\.put\('\/api\/categories\/:categoryName\/image'/);
    assert.match(server, /authorizeAdminSectionRequest\(req, 'products'\)/);
    assert.match(server, /categoryImages\[name\] = imageUrl/);
    assert.match(admin, /uploadAdminImage\(file, 'products'\)/);
    assert.match(admin, /\/api\/categories\/\$\{encodeURIComponent\(category\)\}\/image/);
    assert.match(header, /fetch\('\/api\/categories'\)/);
    assert.match(header, /className="uzum-category-sticker"/);
    assert.match(css, /\.uzum-category-sticker\s*\{/);
});

test('includes role management controls', function () {
    const html = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
    const admin = fs.readFileSync(path.join(root, 'admin.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'admin.css'), 'utf8');
    const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

    assert.match(html, /id="admin-role-form"/);
    assert.match(html, /id="admin-role-list"/);
    assert.match(admin, /\/api\/admin\/roles/);
    assert.match(admin, /editButton/);
    assert.match(admin, /removeButton/);
    assert.match(admin, /fa-pen-to-square/);
    assert.match(admin, /fa-trash/);
    assert.match(css, /\.admin-role-manager\s*\{\s*grid-column: 1 \/ -1;/);
    assert.match(css, /\.admin-staff-panel table,\s*\.admin-role-manager table/);
    assert.match(
        server,
        /app\.post\('\/api\/manage-admin-staff', \(req, res\) =>\s*forwardNetlifyFunction\(manageAdminStaffFunction\.handler, req, res\)\s*\);/
    );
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

test('Vercel product saves require admin authorization and Firebase Storage uploads are supported', function () {
    const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    const admin = fs.readFileSync(path.join(root, 'admin.js'), 'utf8');

    assert.match(server, /app\.put\('\/api\/products\/:productId'/, 'Product update route is expected');
    assert.match(server, /authorizeAdminSectionRequest\(req, 'products'\)/);
    assert.match(server, /firestore\.collection\('products'\)\.doc\(product\.id\)/);
    assert.match(admin, /uploadBytes\(imageRef, file, \{ contentType: file\.type \}\)/);
    assert.match(admin, /return getDownloadURL\(uploaded\.ref\)/);
});

test('header keeps search, notifications and cart in the requested order', function () {
    const css = fs.readFileSync(path.join(root, 'nav.css'), 'utf8');
    const header = fs.readFileSync(path.join(root, 'react', 'src', 'components', 'Header.jsx'), 'utf8');

    assert.match(css, /\.header-actions \.header-notifications\s*\{\s*order:\s*4;/);
    assert.match(css, /\.header-actions \.header-cart\s*\{\s*order:\s*5;/);
    assert.match(css, /\.header-search-form\s*\{[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+34px/);
    assert.match(header, /<button className="header-icon theme-toggle uzum-theme"/);
    assert.match(header, /<button className="uzum-action header-cart"/);
});

test('includes product images in the static build', function () {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    assert.equal(config.buildCommand, 'node scripts/build-vercel.js --react');

    execFileSync(process.execPath, [path.join(root, 'scripts', 'build-vercel.js'), '--react'], {
        cwd: root
    });

    const outputIndex = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    assert.match(outputIndex, /<div id="root"><\/div>/, 'Expected the React app entry point');
    assert.match(outputIndex, /\/assets\/index-[^"]+\.js/, 'Expected the built React bundle');
    assert.ok(fs.existsSync(path.join(root, 'public', 'admin.html')), 'Expected the legacy admin iframe page');
    assert.ok(fs.existsSync(path.join(root, 'public', 'product.html')), 'Expected the legacy product iframe page');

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
