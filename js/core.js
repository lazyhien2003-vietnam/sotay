/* =====================================================================
   LÕI DÙNG CHUNG (chạy cả trên trình duyệt lẫn Edge Function)
   - Ngày tháng, định dạng tiền
   - Lịch âm Việt Nam (thuật toán Hồ Ngọc Đức, múi giờ +7)
   - Tính các lần xuất hiện của việc lặp / mốc (dương & âm lịch)
   ===================================================================== */
(function (G) {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseD = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, k) => { const d = parseD(s); d.setDate(d.getDate() + k); return ymd(d); };
  const dim = (y, m) => new Date(y, m, 0).getDate();                 // m: 1..12
  const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
  const dow = s => parseD(s).getDay();

  /* ---------------- Lịch âm (Hồ Ngọc Đức) ---------------- */
  const INT = Math.floor, PI = Math.PI;
  function jdFromDate(dd, mm, yy) {
    const a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
    if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
    return jd;
  }
  function jdToDate(jd) {
    let a, b, c;
    if (jd > 2299160) { a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT((b * 146097) / 4); }
    else { b = 0; c = jd + 32082; }
    const d = INT((4 * c + 3) / 1461), e = c - INT((1461 * d) / 4), m = INT((5 * e + 2) / 153);
    return [e - INT((153 * m + 2) / 5) + 1, m + 3 - 12 * INT(m / 10), b * 100 + d - 4800 + INT(m / 10)];
  }
  function newMoon(k) {
    const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
    let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr));
    C1 = C1 + 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    const deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return Jd1 + C1 - deltat;
  }
  function sunLongitude(jdn) {
    const T = (jdn - 2451545.0) / 36525, T2 = T * T, dr = PI / 180;
    const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    let DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
    DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    let L = (L0 + DL) * dr; L = L - PI * 2 * INT(L / (PI * 2)); return L;
  }
  const TZ = 7;
  const sunLong = dn => INT(sunLongitude(dn - 0.5 - TZ / 24) / PI * 6);
  const newMoonDay = k => INT(newMoon(k) + 0.5 + TZ / 24);
  function lunarMonth11(yy) {
    const off = jdFromDate(31, 12, yy) - 2415021, k = INT(off / 29.530588853);
    let nm = newMoonDay(k); if (sunLong(nm) >= 9) nm = newMoonDay(k - 1); return nm;
  }
  function leapMonthOffset(a11) {
    const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
    let last, i = 1, arc = sunLong(newMoonDay(k + i));
    do { last = arc; i++; arc = sunLong(newMoonDay(k + i)); } while (arc !== last && i < 14);
    return i - 1;
  }
  /** Dương → âm: trả {day, month, year, leap} */
  function toLunar(s) {
    const [yy, mm, dd] = String(s).split('-').map(Number);
    const dn = jdFromDate(dd, mm, yy), k = INT((dn - 2415021.076998695) / 29.530588853);
    let monthStart = newMoonDay(k + 1); if (monthStart > dn) monthStart = newMoonDay(k);
    let a11 = lunarMonth11(yy), b11 = a11, ly;
    if (a11 >= monthStart) { ly = yy; a11 = lunarMonth11(yy - 1); } else { ly = yy + 1; b11 = lunarMonth11(yy + 1); }
    const day = dn - monthStart + 1, diff = INT((monthStart - a11) / 29);
    let leap = 0, month = diff + 11;
    if (b11 - a11 > 365) { const lmd = leapMonthOffset(a11); if (diff >= lmd) { month = diff + 10; if (diff === lmd) leap = 1; } }
    if (month > 12) month -= 12;
    if (month >= 11 && diff < 4) ly -= 1;
    return { day, month, year: ly, leap };
  }
  /** Ngày Julian bắt đầu tháng âm (month, year, leap) – null nếu không có tháng nhuận đó */
  function lunarMonthStart(month, year, leap) {
    let a11, b11;
    if (month < 11) { a11 = lunarMonth11(year - 1); b11 = lunarMonth11(year); } else { a11 = lunarMonth11(year); b11 = lunarMonth11(year + 1); }
    const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
    let off = month - 11; if (off < 0) off += 12;
    if (b11 - a11 > 365) {
      const lo = leapMonthOffset(a11); let lm = lo - 2; if (lm < 0) lm += 12;
      if (leap && month !== lm) return null; else if (leap || off >= lo) off += 1;
    } else if (leap) return null;
    return newMoonDay(k + off);
  }
  /** Âm → dương. Ngày 30 ở tháng thiếu (29 ngày) → lấy ngày cuối tháng. */
  function fromLunar(day, month, year, leap) {
    const st = lunarMonthStart(month, year, !!leap); if (st == null) return null;
    const nx = lunarMonthStart(month === 12 ? 1 : month + 1, month === 12 ? year + 1 : year, false);
    const len = nx - st > 0 && nx - st <= 30 ? nx - st : 30;
    const [d, m, y] = jdToDate(st + Math.min(day, len) - 1);
    return y + '-' + pad(m) + '-' + pad(d);
  }
  const lunarLabel = s => { const l = toLunar(s); return l.day + '/' + l.month + (l.leap ? ' nhuận' : '') + ' ÂL'; };

  /* ---------------- Các lần xuất hiện của việc lặp / mốc ---------------- */
  /** Danh sách ngày (yyyy-mm-dd) của item trong [from, to] */
  function occurrences(it, from, to, limit) {
    limit = limit || 1000;
    const out = [];
    const rep = it.repeat || 'none';
    const start = it.start_date || it.due_date;
    if (!start) return out;
    if (rep === 'none') { const d = it.kind === 'milestone' ? start : (it.due_date || start); if (d >= from && d <= to) out.push(d); return out; }
    let end = to; if (it.repeat_end && it.repeat_end < end) end = it.repeat_end;
    const lo = from > start ? from : start;
    if (lo > end) return out;
    if (rep === 'daily' || rep === 'weekdays') {
      for (let d = lo; d <= end && out.length < limit; d = addDays(d, 1)) { if (rep === 'weekdays') { const w = dow(d); if (w === 0 || w === 6) continue; } out.push(d); }
      return out;
    }
    if (rep === 'weekly') {
      let k = Math.ceil(diffDays(start, lo) / 7); if (k < 0) k = 0;
      for (let d = addDays(start, 7 * k); d <= end && out.length < limit; d = addDays(d, 7)) out.push(d);
      return out;
    }
    const s = parseD(start), sd = s.getDate(), sm = s.getMonth() + 1;
    if (rep === 'monthly') {
      const l = parseD(lo); let y = l.getFullYear(), m = l.getMonth() + 1;
      for (let g = 0; g < 2400 && out.length < limit; g++) {
        const d = y + '-' + pad(m) + '-' + pad(Math.min(sd, dim(y, m)));
        if (d > end) break; if (d >= lo) out.push(d);
        m++; if (m > 12) { m = 1; y++; }
      }
      return out;
    }
    if (rep === 'yearly') {
      const y0 = parseD(lo).getFullYear() - 1, y1 = parseD(end).getFullYear() + 1;
      for (let y = y0; y <= y1 && out.length < limit; y++) {
        let d;
        if (it.lunar) {
          const ld = it.lunar_day || toLunar(start).day, lm = it.lunar_month || toLunar(start).month;
          d = fromLunar(ld, lm, y, false);
          // ngày âm tháng 11, 12 của năm âm y nằm sang đầu năm dương y+1 – vòng lặp đã bao y-1..y+1
        } else d = y + '-' + pad(sm) + '-' + pad(Math.min(sd, dim(y, sm)));
        if (d && d >= lo && d <= end) out.push(d);
      }
      out.sort(); return out;
    }
    return out;
  }
  /** Lần kế tiếp >= day (hoặc null) */
  function nextOcc(it, day, horizon) { const o = occurrences(it, day, addDays(day, horizon || 800), 1); return o[0] || null; }
  /** Lần gần nhất <= day */
  function prevOcc(it, day) {
    const rep = it.repeat || 'none';
    const span = rep === 'yearly' ? 400 : rep === 'monthly' ? 35 : rep === 'weekly' ? 8 : rep === 'none' ? 100000 : 4;
    const o = occurrences(it, addDays(day, -span), day); return o.length ? o[o.length - 1] : null;
  }
  /** Đếm số lần trong chuỗi */
  function countOcc(it) { if (!it.repeat_end) return null; return occurrences(it, it.start_date || it.due_date, it.repeat_end, 20000).length; }

  /** Tiền: "65k" · "1,5tr" · "2 tỷ" · "120.000" · "=650k+400k" */
  function parseMoney(s) {
    s = String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, '').replace(/đ$/, '');
    if (!s) return NaN;
    if (s[0] === '=') {
      const parts = s.slice(1).match(/[+-]?[^+-]+/g) || []; let t = 0;
      for (const p of parts) { const v = parseMoney(p.replace(/^[+-]/, '')); if (isNaN(v)) return NaN; t += p[0] === '-' ? -v : v; }
      return t;
    }
    const neg = s[0] === '-'; if (neg) s = s.slice(1);
    const m = s.match(/^([\d.,]+)(k|ng|nghìn|ngàn|tr|triệu|trieu|m|tỷ|ty|tỉ|ti|b)?$/);
    if (!m) return NaN;
    const unit = m[2] ? ({ k: 1e3, ng: 1e3, 'nghìn': 1e3, 'ngàn': 1e3, tr: 1e6, 'triệu': 1e6, trieu: 1e6, m: 1e6, 'tỷ': 1e9, ty: 1e9, 'tỉ': 1e9, ti: 1e9, b: 1e9 })[m[2]] : 1;
    let num = m[1];
    if (unit > 1) num = num.replace(',', '.');
    else num = num.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');
    const v = parseFloat(num); return isNaN(v) ? NaN : Math.round(v * unit) * (neg ? -1 : 1);
  }

  G.Core = { pad, ymd, parseD, addDays, dim, diffDays, dow, toLunar, fromLunar, lunarLabel, occurrences, nextOcc, prevOcc, countOcc, parseMoney };
})(typeof window !== 'undefined' ? window : globalThis);
