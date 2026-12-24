function getCaptionValue(lines, label) {
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const line = lines.find(value => new RegExp(`\\b${escapedLabel}\\s*:\\s*(.+)$`, 'i').test(value));
    if (!line) return '';
    return line.match(new RegExp(`\\b${escapedLabel}\\s*:\\s*(.+)$`, 'i'))[1].trim();
}

function parseProductRequestCaption(caption) {
    if (typeof caption !== 'string' || caption.length > 2000) return null;

    const lines = caption.split(/\r?\n/);
    const code = getCaptionValue(lines, 'Code');
    const name = getCaptionValue(lines, 'Name');
    const category = getCaptionValue(lines, 'Category');
    const unit = getCaptionValue(lines, 'Unit');
    const rawPrice = getCaptionValue(lines, 'Sales narxi');
    if (!/^[\d\s,.'‘’]+(?:\s*(?:so['‘’]?m|sum|uzs))?$/i.test(rawPrice)) return null;
    const priceDigits = rawPrice.replace(/[^\d]/g, '');
    const price = Number(priceDigits);

    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(code) ||
        !name.trim() || name.length > 150 ||
        !category.trim() || category.length > 100 ||
        !unit.trim() || unit.length > 30 ||
        !priceDigits || !Number.isSafeInteger(price) || price <= 0) {
        return null;
    }

    return {
        code,
        name: name.trim(),
        category: category.trim(),
        unit: unit.trim().toLowerCase(),
        price
    };
}

function createApprovedProduct(request, products, imageUrl, now = new Date().toISOString()) {
    if (!request || !Array.isArray(products) || typeof imageUrl !== 'string' || !imageUrl.trim()) {
        throw new Error('Mahsulot so‘rovi yoki rasmi yaroqsiz.');
    }

    const code = String(request.code || '');
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(code) ||
        typeof request.name !== 'string' || !request.name.trim() ||
        typeof request.category !== 'string' || !request.category.trim() ||
        typeof request.unit !== 'string' || !request.unit.trim() ||
        !Number.isSafeInteger(request.price) || request.price <= 0) {
        throw new Error('Mahsulot so‘rovi ma’lumotlari noto‘g‘ri.');
    }
    if (products.some(product => product && String(product.id).toLowerCase() === code.toLowerCase())) {
        throw new Error('Bu mahsulot kodi bazada allaqachon mavjud.');
    }

    const maxDisplayId = products.reduce((maximum, product) =>
        Math.max(maximum, Number(product && product.displayId) || 0), 0);
    const maxOrder = products.reduce((maximum, product) =>
        Math.max(maximum, Number(product && product.order) || 0), -1);

    return {
        id: code,
        name: request.name.trim(),
        category: request.category.trim(),
        price: request.price,
        unit: request.unit.trim(),
        imageUrl: imageUrl.trim(),
        displayId: maxDisplayId + 1,
        images: [],
        order: maxOrder + 1,
        active: true,
        createdAt: now,
        updatedAt: now
    };
}

module.exports = { createApprovedProduct, parseProductRequestCaption };
