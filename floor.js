// سُرى: الجلسات والطاولات والطابور والحجوزات (مشترك بين صفحة الحجز وشاشة الاستقبال)

// ⚙️ رابط سكربت قوقل. فاضي = نموذج يحفظ على نفس الجهاز بس
const Q_API = '';

// أنواع الجلسات
const ZONES = [
  { id: 'in', name: 'داخلي', icon: '☕', desc: 'وسط الكافيه' },
  { id: 'win', name: 'بجنب الشباك', icon: '🪟', desc: 'إطلالة وهدوء' },
  { id: 'fam', name: 'عائلي', icon: '👨‍👩‍👧', desc: 'غرف خاصة' },
  { id: 'out', name: 'خارجي', icon: '🌙', desc: 'جلسات الحوش' }
];

// خريطة الطاولات (إحداثيات داخل رسمة 360×440)
const TABLES = [
  { id: 'W1', zone: 'win', seats: 2, x: 30, y: 44, w: 54, h: 40 },
  { id: 'W2', zone: 'win', seats: 2, x: 104, y: 44, w: 54, h: 40 },
  { id: 'W3', zone: 'win', seats: 2, x: 178, y: 44, w: 54, h: 40 },
  { id: 'T1', zone: 'in', seats: 4, x: 30, y: 132, w: 64, h: 52, round: 1 },
  { id: 'T2', zone: 'in', seats: 4, x: 120, y: 132, w: 64, h: 52, round: 1 },
  { id: 'T3', zone: 'in', seats: 4, x: 30, y: 210, w: 64, h: 52, round: 1 },
  { id: 'T4', zone: 'in', seats: 6, x: 120, y: 210, w: 84, h: 52, round: 1 },
  { id: 'F1', zone: 'fam', seats: 6, x: 262, y: 54, w: 72, h: 90 },
  { id: 'F2', zone: 'fam', seats: 8, x: 262, y: 168, w: 72, h: 100 },
  { id: 'O1', zone: 'out', seats: 4, x: 30, y: 336, w: 70, h: 52, round: 1 },
  { id: 'O2', zone: 'out', seats: 4, x: 126, y: 336, w: 70, h: 52, round: 1 },
  { id: 'O3', zone: 'out', seats: 6, x: 222, y: 336, w: 100, h: 52, round: 1 }
];

// متوسط مدة الجلسة بالدقايق، ومنه نقدّر الانتظار
const AVG_MIN = 40;
// أوقات الحجز بموعد
const BOOK_HOURS = [16, 23]; // من 4 العصر لين 11 الليل، كل نص ساعة

const Q_ST = ['ينتظر', 'جاهزة', 'جلس', 'انتهى', 'ملغي', 'لم يحضر'];
const zoneOf = id => ZONES.find(z => z.id === id);
const tableOf = id => TABLES.find(t => t.id === id);
const qpad = n => String(n).padStart(2, '0');
const qymd = d => `${d.getFullYear()}-${qpad(d.getMonth() + 1)}-${qpad(d.getDate())}`;
const AR_D = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const dayAr = s => { const d = new Date(s + 'T12:00'); return `${AR_D[d.getDay()]} ${d.getDate()} ${AR_M[d.getMonth()]}`; };
const t12 = t => { let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'ص' : 'م'; h = h % 12 || 12; return `${h}:${qpad(m)} ${ap}`; };
function bookSlots() { const o = []; for (let h = BOOK_HOURS[0]; h < BOOK_HOURS[1]; h++) for (const m of [0, 30]) o.push(`${qpad(h)}:${qpad(m)}`); return o; }

// ===== التخزين: النظام لو موجود، وإلا ذاكرة الجهاز =====
const QLS = 'sura-q';
function qLoad() { try { return JSON.parse(localStorage.getItem(QLS)) || { list: [], tables: {} }; } catch (e) { return { list: [], tables: {} }; } }
function qSave(d) { try { localStorage.setItem(QLS, JSON.stringify(d)); } catch (e) { } }
async function qGet(o) { const r = await fetch(Q_API + '?' + new URLSearchParams(o), { cache: 'no-store' }); return JSON.parse(await r.text()); }
async function qPost(o) { const r = await fetch(Q_API, { method: 'POST', body: JSON.stringify(o) }); return JSON.parse(await r.text()); }

// حالة الطاولات: فاضية / مشغولة / محجوزة
const tblSt = (D, id) => D.tables[id] || 'free';

// كم مجموعة قبلك في نفس نوع الجلسة
function aheadOf(D, e) {
  return D.list.filter(x => x.kind === 'q' && x.st === 'ينتظر' && x.zone === e.zone && x.no !== e.no && x.t < e.t).length;
}
// الانتظار المتوقع بالدقايق لمجموعة جديدة أو موجودة
function waitFor(D, zone, size, ahead) {
  const fit = TABLES.filter(t => t.zone === zone && t.seats >= size);
  if (!fit.length) return null;
  const free = fit.filter(t => tblSt(D, t.id) === 'free').length;
  if (ahead === 0 && free > 0) return 0;
  const n = Math.max(1, fit.length);
  return Math.max(5, Math.round(((ahead + 1 - free) / n) * AVG_MIN / 5) * 5);
}
// الحجوزات بموعد اللي ماخذة طاولات النوع في نفس الوقت (ساعة ونص لكل حجز)
function bookedAt(D, zone, date, time) {
  const tm = s => +s.slice(0, 2) * 60 + +s.slice(3);
  return D.list.filter(x => x.kind === 'b' && x.zone === zone && x.date === date && x.st !== 'ملغي' && x.st !== 'لم يحضر' && Math.abs(tm(x.time) - tm(time)) < 90).length;
}
function bookFree(D, zone, size, date, time) {
  const fit = TABLES.filter(t => t.zone === zone && t.seats >= size).length;
  return fit - bookedAt(D, zone, date, time);
}

// رسم الخريطة: hi = نوع الجلسة المختار، mine = طاولتك
function floorSVG(D, hi, mine) {
  const col = { free: 'var(--fr)', busy: 'var(--bz)', held: 'var(--hd)' };
  const tb = TABLES.map(t => {
    const st = tblSt(D, t.id), on = !hi || t.zone === hi, me = t.id === mine;
    const r = t.round ? 18 : 8;
    return `<g class="tb${on ? '' : ' dim'}${me ? ' me' : ''}" data-t="${t.id}"><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="${r}" fill="${me ? 'var(--acc)' : col[st]}"/>
<text x="${t.x + t.w / 2}" y="${t.y + t.h / 2 - 3}" text-anchor="middle" class="tn">${t.id}</text><text x="${t.x + t.w / 2}" y="${t.y + t.h / 2 + 13}" text-anchor="middle" class="ts">${t.seats} أشخاص</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 360 440" class="floor" role="img" aria-label="خريطة جلسات الكافيه">
<rect x="6" y="6" width="348" height="296" rx="16" class="room"/>
<line x1="24" y1="20" x2="236" y2="20" class="win"/><text x="130" y="36" text-anchor="middle" class="lb">الشباك</text>
<rect x="250" y="40" width="96" height="242" rx="10" class="famw"/><text x="298" y="296" text-anchor="middle" class="lb">غرف عائلية</text>
<rect x="30" y="276" width="110" height="18" rx="6" class="ctr"/><text x="85" y="289" text-anchor="middle" class="lb2">الكاونتر</text>
<text x="200" y="290" text-anchor="middle" class="lb">⬆ المدخل</text>
<rect x="6" y="316" width="348" height="118" rx="16" class="out"/><text x="180" y="428" text-anchor="middle" class="lb">الجلسات الخارجية</text>
${tb}</svg>`;
}
