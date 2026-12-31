# تشغيل السيرفر (خطوات صاحب المشروع)

السيرفر اختياري: ما دام `SERVER_URL` فارغاً في `src/net/server/config.js` تعمل اللعبة كما هي (غرف عبر وسيط MQTT العام)، ولا تظهر شاشة الحساب والأصدقاء.

لا ترسل أي كلمة سر أو مفتاح في المحادثة. كل الأسرار تُكتب في طرفيتك أنت فقط.

1. أنشئ حساباً مجانياً في https://dash.cloudflare.com
2. ثبّت Node.js، ثم من مجلد `server` نفّذ: `npx wrangler login`
3. راجع `wrangler.toml`: سطر `ALLOWED_ORIGINS` يجب أن يحوي عنوان موقع اللعبة.
4. للاتصال عبر شبكات الجوال (TURN): في لوحة Cloudflare افتح Realtime ثم TURN وأنشئ مفتاحاً، ثم:
   - `npx wrangler secret put TURN_KEY_ID`
   - `npx wrangler secret put TURN_KEY_API_TOKEN`
5. انشر السيرفر: `npx wrangler deploy` وانسخ العنوان الذي يظهر (مثل `https://fursan-arena.<اسمك>.workers.dev`).
6. ضع العنوان في `src/net/server/config.js`: `export const SERVER_URL = 'https://...';` ثم انشر اللعبة.
7. للتراجع: أرجع السطر فارغاً وانشر اللعبة.

**الحدود المجانية** (وقت الكتابة، راجعها في صفحة الأسعار): 100 ألف طلب يومياً، و100 ألف صف مكتوب، و5 ملايين صف مقروء.

**لم يُختبر على Cloudflare الحقيقي.** الكود مختبر فقط على محاكاة محلية (`tests/server/`، `tests/online-server.test.mjs`)، فتوقّع احتمال تعديل بعد أول نشر، خصوصاً في `src/index.js`.
