const generateProductBack = require('./_shared/generate-product-back');

exports.handler = async event => {
    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            headers: { Allow: 'POST' },
            body: JSON.stringify({ success: false, message: 'Faqat POST so‘rovi qabul qilinadi.' })
        };
    }

    try {
        const { imageDataUrl, productName } = JSON.parse(event.body || '{}');
        const image = await generateProductBack({ imageDataUrl, productName });
        return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ success: true, imageDataUrl: image })
        };
    } catch (error) {
        console.error('AI mahsulot rasmi yaratilmadi:', error.message);
        return {
            statusCode: error.statusCode || 500,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                success: false,
                message: error.publicMessage || 'AI rasm yaratishda xatolik yuz berdi.'
            })
        };
    }
};
