const test = require('node:test');
const assert = require('node:assert/strict');
const {
    createApprovedProduct,
    parseProductRequestCaption
} = require('../product-request-helpers');

const validCaption = [
    '📦 YANGI MAHSULOT',
    '',
    '🆔 Code: 147',
    '📌 Name: anker gayka 10x60',
    '📂 Category: Umumiy',
    '📏 Unit: Dona',
    '💰 Sales narxi: 1 300 so‘m'
].join('\n');

test('parses the Telegram product caption format', function () {
    assert.deepEqual(parseProductRequestCaption(validCaption), {
        code: '147',
        name: 'anker gayka 10x60',
        category: 'Umumiy',
        unit: 'dona',
        price: 1300
    });
});

test('rejects incomplete or non-numeric product captions', function () {
    assert.equal(parseProductRequestCaption(validCaption.replace('Name:', 'Title:')), null);
    assert.equal(parseProductRequestCaption(validCaption.replace('1 300 so‘m', 'arzon')), null);
});

test('parses the exact Telegram attachment caption format', function () {
    const attachmentCaption = [
        '📦 YANGI MAHSULOT',
        'ID  Code: 152',
        '📌 Name: anker gayka 12x80',
        '📂 Category: Umumiy',
        '📏 Unit: Dona',
        '💰 Sales narxi: 2800'
    ].join('\n');

    assert.deepEqual(parseProductRequestCaption(attachmentCaption), {
        code: '152',
        name: 'anker gayka 12x80',
        category: 'Umumiy',
        unit: 'dona',
        price: 2800
    });
});

test('creates an approved catalog product with the next display order', function () {
    const request = parseProductRequestCaption(validCaption);
    const product = createApprovedProduct(
        request,
        [{ id: 'existing', displayId: 7, order: 4 }],
        '/uploads/request.jpg',
        '2026-12-24T00:00:00.000Z'
    );

    assert.deepEqual(product, {
        id: '147',
        name: 'anker gayka 10x60',
        category: 'Umumiy',
        price: 1300,
        unit: 'dona',
        imageUrl: '/uploads/request.jpg',
        displayId: 8,
        images: [],
        order: 5,
        active: true,
        createdAt: '2026-12-24T00:00:00.000Z',
        updatedAt: '2026-12-24T00:00:00.000Z'
    });
});

test('prevents an accepted request from duplicating an existing product code', function () {
    assert.throws(() => createApprovedProduct(
        { code: '147', name: 'Mahsulot', category: 'Umumiy', unit: 'dona', price: 1300 },
        [{ id: '147' }],
        '/uploads/request.jpg'
    ), /allaqachon mavjud/);
});
