// سُكّر: الجلسات والطاولات والطابور والحجوزات (مشترك بين صفحة الحجز وشاشة الاستقبال)

// ⚙️ رابط سكربت قوقل. فاضي = نموذج يحفظ على نفس الجهاز بس
const Q_API = '';

// أنواع الجلسات
const ZONES = [
  { id: 'in', name: 'داخلي', icon: '☕', desc: 'وسط الكافيه' },
  { id: 'win', name: 'بجنب الشباك', icon: '🪟', desc: 'إطلالة وهدوء' },
  { id: 'fam', name: 'عائلي', icon: '👨‍👩‍👧', desc: 'غرف خاصة' },
  { id: 'out', name: 'خارجي', icon: '🌙', desc: 'جلسات الحوش' }
];

// خريطة الطاولات (إحداثيات داخل رسمة 360×440). المالك يعدّلها من لوحة سُكّر ← الجلسات
let TABLES = [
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
let AVG_MIN = 40;
// أوقات الحجز بموعد
let BOOK_HOURS = [16, 23]; // من 4 العصر لين 11 الليل، كل نص ساعة

const DEF_FLOOR = { tables: JSON.parse(JSON.stringify(TABLES)), avg: AVG_MIN, hours: BOOK_HOURS.slice() };
// إعدادات الجلسات من لوحة سُكّر (لو المالك عدّلها)
function applyFloor(c) {
  const f = c && c.floor; if (!f) return;
  if (Array.isArray(f.tables) && f.tables.length) TABLES = f.tables.filter(t => t && t.id && zoneOf(t.zone)).map(t => ({ id: String(t.id).slice(0, 4), zone: t.zone, seats: Math.min(20, Math.max(1, +t.seats || 2)), x: +t.x || 0, y: +t.y || 0, w: +t.w || 60, h: +t.h || 48, round: t.round ? 1 : 0 }));
  if (+f.avg >= 10 && +f.avg <= 240) AVG_MIN = +f.avg;
  if (Array.isArray(f.hours) && f.hours[0] < f.hours[1]) BOOK_HOURS = [Math.max(0, +f.hours[0]), Math.min(24, +f.hours[1])];
}
function cachedCfg() { try { return JSON.parse(localStorage.getItem(localStorage.getItem('sura-admin-demo') === '1' ? 'sura-admin' : 'sura-cfg')) || {}; } catch (e) { return {}; } }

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

// رسم الخريطة: hi = نوع الجلسة المختار، mine = طاولتك أو الطاولة المختارة
// كل نوع جلسة ينرسم له مكان حول طاولاته تلقائيًا، فالمالك يحرك الطاولات بس
const ZONE_BG = { in: 'var(--zin,#FF6F9F14)', win: 'var(--zwin,#7fb2d61f)', fam: 'var(--zfam,#b5637e14)', out: 'var(--zout,#2f6b4f14)' };
function floorSVG(D, hi, mine) {
  const col = { free: 'var(--fr)', busy: 'var(--bz)', held: 'var(--hd)' };
  const areas = ZONES.map(z => {
    const ts = TABLES.filter(t => t.zone === z.id); if (!ts.length) return '';
    const x1 = Math.max(4, Math.min(...ts.map(t => t.x)) - 12), y1 = Math.max(4, Math.min(...ts.map(t => t.y)) - 26), x2 = Math.min(356, Math.max(...ts.map(t => t.x + t.w)) + 12), y2 = Math.min(436, Math.max(...ts.map(t => t.y + t.h)) + 12);
    return `<g class="area${!hi || hi === z.id ? '' : ' dim'}"><rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="14" fill="${ZONE_BG[z.id]}" class="${z.id === 'out' ? 'out' : 'room'}"/><text x="${x2 - 10}" y="${y1 + 16}" direction="rtl" text-anchor="start" class="lb">${z.icon} ${z.name}</text></g>`;
  }).join('');
  const tb = TABLES.map(t => {
    const st = tblSt(D, t.id), on = !hi || t.zone === hi, me = t.id === mine;
    const r = t.round ? Math.min(t.w, t.h) / 2.6 : 8;
    return `<g class="tb${on ? '' : ' dim'}${me ? ' me' : ''}" data-t="${t.id}"><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="${r}" fill="${me ? 'var(--acc)' : col[st]}"/>
<text x="${t.x + t.w / 2}" y="${t.y + t.h / 2 - 3}" text-anchor="middle" class="tn">${t.id}</text><text x="${t.x + t.w / 2}" y="${t.y + t.h / 2 + 13}" text-anchor="middle" class="ts">${t.seats} أشخاص</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 360 440" class="floor" role="img" aria-label="خريطة جلسات الكافيه">${areas}${tb}</svg>`;
}

applyFloor(cachedCfg());
