const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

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
