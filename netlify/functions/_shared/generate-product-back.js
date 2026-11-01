const MAX_IMAGE_DATA_URL_LENGTH = 4_000_000;
const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+={0,2})$/;

module.exports = async function generateProductBack({ imageDataUrl, productName }) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        const error = new Error('OPENAI_API_KEY is not configured.');
        error.statusCode = 503;
        error.publicMessage = 'AI xizmati sozlanmagan. OpenAI API kalitini server sozlamalariga kiriting.';
        throw error;
    }

    if (typeof imageDataUrl !== 'string' || imageDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
        const error = new Error('Image is missing or exceeds the allowed size.');
        error.statusCode = 400;
        error.publicMessage = 'Rasm tanlang. Rasm hajmi juda katta bo‘lsa, kichikroq surat tanlang.';
        throw error;
    }

    const imageMatch = IMAGE_DATA_URL_PATTERN.exec(imageDataUrl);
    if (!imageMatch) {
        const error = new Error('Unsupported image data URL.');
        error.statusCode = 400;
        error.publicMessage = 'PNG, JPG yoki WebP formatidagi rasmni tanlang.';
        throw error;
    }

    const imageType = imageMatch[1];
    const name = typeof productName === 'string' ? productName.trim().slice(0, 80) : '';
    const description = name || 'qurilish mahsuloti';
    const prompt = [
        `Create a realistic rear-view product photo of the exact ${description} shown in the input image.`,
        'Keep its material, color, shape, scale, and overall product identity consistent with the input.',
        'Show only one product, centered, from directly behind, on a simple neutral light-gray studio background.',
        'Do not invent or add readable brand names, labels, certifications, measurements, or technical specifications.',
        'This is an approximate AI-generated reverse view, not a verified photograph of the real product.'
    ].join(' ');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);

    try {
        const response = await fetch('https://api.openai.com/v1/responses', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'gpt-6-astra',
                input: [{
                    role: 'user',
                    content: [
                        { type: 'input_text', text: prompt },
                        { type: 'input_image', image_url: imageDataUrl, detail: 'high' }
                    ]
                }],
                tools: [{
                    type: 'image_generation',
                    model: 'gpt-image-2.5-flare',
                    action: 'edit',
                    size: '1024x1024'
                }]
            }),
            signal: controller.signal
        });

        const result = await response.json();
        if (!response.ok) {
            const error = new Error(result.error?.message || `OpenAI returned HTTP ${response.status}.`);
            error.statusCode = response.status === 429 ? 429 : 502;
            error.publicMessage = response.status === 429
                ? 'AI so‘rovlari limiti tugagan yoki billing sozlanmagan. OpenAI hisobingizni tekshiring.'
                : 'AI rasm yaratolmadi. API kaliti va OpenAI hisob sozlamalarini tekshiring.';
            throw error;
        }

        const generatedImage = result.output
            ?.find(item => item.type === 'image_generation_call')
            ?.result;

        if (typeof generatedImage !== 'string' || !generatedImage) {
            const error = new Error('OpenAI response did not contain a generated image.');
            error.statusCode = 502;
            error.publicMessage = 'AI javobida rasm topilmadi. Boshqa surat bilan qayta urinib ko‘ring.';
            throw error;
        }

        return `data:image/png;base64,${generatedImage}`;
    } catch (error) {
        if (error.name === 'AbortError') {
            error.statusCode = 504;
            error.publicMessage = 'AI juda uzoq javob berdi. Birozdan keyin qayta urinib ko‘ring.';
        }
        throw error;
    } finally {
        clearTimeout(timeout);
    }
};
