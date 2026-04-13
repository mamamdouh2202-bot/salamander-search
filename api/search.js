/**
 * 🔍 نقطة نهاية البحث الآمنة
 * يتعامل مع Google Custom Search API ويضيف إشعار ديسكورد (اختياري)
 * جميع المفاتيح مخزنة في متغيرات البيئة (Environment Variables)
 */
module.exports = async (req, res) => {
    // إعدادات الأمان و CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    
    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'GET') return res.status(405).json({ error: 'الطريقة غير مدعومة' });

    // استخراج وتنظيف مدخلات البحث
    const q = req.query.q?.trim();
    if (!q || q.length < 3) return res.status(400).json({ error: 'كلمة البحث قصيرة جداً' });

    // تحميل المفاتيح من البيئة (آمن 100%)
    const GOOGLE_KEY = process.env.GOOGLE_API_KEY;
    const GOOGLE_CX  = process.env.GOOGLE_CX;
    const WEBHOOK    = process.env.DISCORD_WEBHOOK_URL;

    if (!GOOGLE_KEY || !GOOGLE_CX) {
        return res.status(500).json({ error: 'إعدادات الخادم غير مكتملة' });
    }

    try {
        // 1️⃣ طلب البيانات من جوجل
        const searchUrl = `https://www.googleapis.com/customsearch/v1?key=${GOOGLE_KEY}&cx=${GOOGLE_CX}&q=${encodeURIComponent(q)}&num=10&safe=active&gl=sa&lr=lang_ar`;
        const response = await fetch(searchUrl, { signal: AbortSignal.timeout(8000) });
        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(data.error?.message || 'فشل في جلب البيانات من جوجل');
        }

        // 2️⃣ تنسيق النتائج
        const results = (data.items || []).map(item => ({
            title: item.title || 'بدون عنوان',
            link: item.link || '#',
            snippet: item.snippet || 'لا يوجد وصف متاح',
            displayLink: item.displayLink || new URL(item.link).hostname
        }));

        // 3️⃣ إرسال إشعار ديسكورد (اختياري - يعمل في الخلفية)
        if (WEBHOOK) {
            fetch(WEBHOOK, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    content: `🦎 **بحث جديد على سلمندر**\n🔍 الموضوع: \`${q}\`\n⏰ الوقت: ${new Date().toLocaleString('ar-EG')}`
                }),
                signal: AbortSignal.timeout(3000)
            }).catch(() => {}); // تجاهل أخطاء الإشعار عشان متوقفش البحث
        }

        // 4️⃣ إرسال الاستجابة مع التخزين المؤقت
        res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
        return res.status(200).json({ results });

    } catch (error) {
        console.error('🔍 خطأ في البحث:', error.message);
        return res.status(500).json({ error: 'حدث خطأ أثناء البحث، يرجى المحاولة لاحقاً' });
    }
};
