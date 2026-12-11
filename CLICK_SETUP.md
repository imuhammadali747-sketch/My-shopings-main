# CLICK PRO to‘lovini sozlash

Hozircha CLICK hisob ma’lumotlari yo‘qligi sababli haqiqiy to‘lov ishga tushmaydi. Quyidagi sozlamalar to‘ldirilmaguncha server to‘lov havolasini bermaydi.

## CLICK’dan olinadigan ma’lumotlar

- `merchant_id` — CLICK Merchant profilingiz ID raqami.
- `service_id` — sayt uchun CLICK xizmati ID raqami.
- `secret_key` — maxfiy kalit. Uni hech qachon frontendga, Git’ga yoki chatga joylamang.

Saytning domenini CLICK Merchant hisobida ruxsat etilgan manzil sifatida ro‘yxatdan o‘tkazing. CLICK’dagi SHOP API uchun Prepare va Complete manzili:

```text
https://SAYT-DOMENINGIZ/.netlify/functions/click-merchant-callback
```

`SAYT-DOMENINGIZ` o‘rniga Netlify’dagi haqiqiy domeningizni yozing. Callback’lar HTTPS va `application/x-www-form-urlencoded` formatida qabul qilinadi.

## Netlify sozlamalari

Netlify → Site configuration → Environment variables bo‘limida quyidagilarni kiriting:

| O‘zgaruvchi | Qiymati |
| --- | --- |
| `CLICK_MERCHANT_ID` | CLICK bergan `merchant_id` |
| `CLICK_SERVICE_ID` | CLICK bergan `service_id` |
| `CLICK_SECRET_KEY` | CLICK bergan `secret_key` |
| `CLICK_RETURN_URL` | To‘lovdan keyin qaytiladigan sayt manzili; ixtiyoriy |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Mavjud Firebase Admin service account JSON’i |

O‘zgaruvchilarni saqlagach Netlify deploy’ni qayta bajaring. Maxfiy kalit `CLICK_SECRET_KEY` faqat server muhitida qoladi. Lokal `.env.example` ichida CLICK qiymatlari atayлан bo‘sh qoldirilgan; haqiqiy qiymatlarni faqat `.env` yoki Netlify server sozlamalariga kiriting.

## To‘lov oqimi

Foydalanuvchi tizimga kirgandan keyin tarif sotib olish tugmasi Firebase’dagi amaldagi tarif narxiga asosan bir martalik CLICK to‘lov havolasini yaratadi. CLICK serverining Prepare va Complete xabarlari imzo, servis, tarif summasi va to‘lov holati bo‘yicha tekshiriladi. Faqat birinchi muvaffaqiyatli Complete’dan keyin foydalanuvchiga 30 kunlik PRO beriladi. Bekor qilingan, noto‘g‘ri yoki takror yuborilgan xabar PRO muddatini bermaydi yoki uzaytirmaydi.

Karta ma’lumot хадгалалт, avtomatik karta bog‘lash va oylik avtomatik yechib olish qo‘shilmagan.

Rasmiy hujjatlar: [CLICK to‘lov havolasi](https://docs.click.uz/click-button), [SHOP API Prepare/Complete](https://docs.click.uz/shop-api/requests), [SHOP API xatolik javoblari](https://docs.click.uz/shop-api/errors).
