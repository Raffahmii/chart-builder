import { useState, useEffect, useRef, useMemo } from 'react'
import * as echarts from 'echarts'
import Papa from 'papaparse'
import './styles.css'

const PAL = ['#4f46e5','#06b6d4','#f43f5e','#f59e0b','#10b981','#8b5cf6','#ec4899','#84cc16','#0ea5e9','#f97316','#14b8a6','#a855f7']
const FONTS = ['Poppins','Inter','Georgia','Courier New','Arial']
const TYPES = { bar:'Bar', stack:'Stacked bar', hbar:'Bar horizontal', line:'Line', step:'Step line', area:'Area', sarea:'Stacked area', scatter:'Scatter', bubble:'Bubble', pie:'Pie', doughnut:'Doughnut', rose:'Rose', radar:'Radar', funnel:'Funnel', treemap:'Treemap', boxplot:'Boxplot' }
const ROUND = ['pie','doughnut','rose','funnel','treemap']
const SAMPLE = 'Bulan,Pemasukan,Pengeluaran,Tabungan\n2026-01-01,5200000,3900000,1300000\n2026-02-01,5200000,4100000,1100000\n2026-03-01,5600000,3700000,1900000\n2026-04-01,5400000,4500000,900000\n2026-05-01,6000000,4200000,1800000\n2026-06-01,6100000,4800000,1300000'
const DEF = { title:'Judul chart', titleSize:22, titleAlign:'left', titleColor:'#111111', subtitle:'', subSize:13, subColor:'#777777', font:'Poppins', textSize:12, textColor:'#444444', axisColor:'#999999', gridColor:'#eeeeee', bg:'#ffffff', legend:true, legendPos:'bottom', legendColor:'#444444', legendSize:12, grid:true, lineWidth:3, colors:PAL, xName:'', yName:'', xLs:12, xLc:'#444444', xLb:false, xLw:110, xNs:13, xNc:'#444444', xNb:false, yLs:12, yLc:'#444444', yLb:false, yLw:110, yNs:13, yNc:'#444444', yNb:false, m:{ t:80, r:30, b:60, l:30 }, labels:[], agg:'sum', nf:'id', dec:0, dl:false, ref:'none', refVal:0, refColor:'#ef4444', sort:'asli', topn:0, others:true }

const num = v => (v === '' || v == null ? NaN : Number(String(v).replace(/[, ]/g, '').replace(/%$/, '')))
function kind(h, rows) {
  const v = rows.map(r => r[h]).filter(x => x !== '' && x != null)
  if (!v.length) return 'kategori'
  if (v.filter(x => !isNaN(num(x))).length / v.length >= .9) return 'angka'
  if (v.filter(x => /^\s*(\d{4}[-\/]\d{1,2}([-\/]\d{1,2})?|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/.test(x) && !isNaN(Date.parse(x))).length / v.length >= .9) return 'tanggal'
  return 'kategori'
}
const mk = (h, rows) => { const t = {}; h.forEach(c => (t[c] = kind(c, rows))); return { h, rows, t } }
function recommend(d, x, nY) {
  if (!nY) return { list: [], why: 'Centang minimal satu kolom angka (Y) selain kolom X.' }
  const u = new Set(d.rows.map(r => r[x])).size
  if (d.t[x] === 'tanggal') return { list: ['line', 'area', 'step', 'sarea'], why: 'X tanggal + Y angka: line/area cocok untuk tren.' }
  if (d.t[x] === 'angka') return { list: ['scatter', 'bubble'], why: 'X dan Y angka: scatter untuk lihat hubungan.' }
  if (nY === 1 && u <= 8) return { list: ['bar', 'pie', 'doughnut', 'rose', 'treemap'], why: 'Kategori sedikit + satu angka: bar atau pie.' }
  return { list: ['bar', 'stack', 'hbar', 'radar', 'boxplot'], why: 'Kategori + angka: bar untuk perbandingan.' }
}

// teks rich: [b]tebal[/b] [i]miring[/i] [u]garis bawah[/u], hanya bagian yang diblok yang berubah
function rich(text, base) {
  const R = {}, out = [], f = { b: 0, i: 0, u: 0 }, re = /\[(\/?)([biu])\]/g
  const push = s => {
    if (!s) return
    const k = 'r' + (f.b ? 'b' : '') + (f.i ? 'i' : '') + (f.u ? 'u' : '')
    R[k] = { ...base, fontWeight: f.b ? 700 : base.fontWeight || 400, fontStyle: f.i ? 'italic' : 'normal' }
    out.push(`{${k}|${f.u ? [...s].map(c => (c === '\n' ? c : c + '\u0332')).join('') : s}}`)
  }
  let last = 0, m
  while ((m = re.exec(text))) { push(text.slice(last, m.index)); f[m[2]] = m[1] ? 0 : 1; last = re.lastIndex }
  push(text.slice(last))
  return { text: out.join(''), rich: R }
}
const AGG = { sum: 'Jumlah (sum)', avg: 'Rata-rata', count: 'Hitung (count)', min: 'Minimum', max: 'Maksimum', median: 'Median' }
const NFS = { plain: 'Polos', id: 'Ribuan (1.234.567)', rp: 'Rupiah (Rp 1.234.567)', rpshort: 'Rupiah singkat (Rp 21,5 jt)', short: 'Singkat (rb, jt, M, T)', kmb: 'Singkat (K, M, B)', pct: 'Persen (12,5%)' }
const SH = { short: [[1e12, ' T'], [1e9, ' M'], [1e6, ' jt'], [1e3, ' rb']], kmb: [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']] }
function aggf(v, mode) {
  if (mode === 'count') return v.length
  if (!v.length) return 0
  const sum = v.reduce((a, b) => a + b, 0)
  if (mode === 'avg') return sum / v.length
  if (mode === 'min') return v.reduce((a, b) => Math.min(a, b))
  if (mode === 'max') return v.reduce((a, b) => Math.max(a, b))
  if (mode === 'median') { const a = [...v].sort((p, q) => p - q), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2 }
  return sum
}
function aggRows(rows, x, ys, mode) {
  const acc = new Map(), raw = new Map(), m = new Map()
  rows.forEach(r => {
    const k = r[x]; if (!acc.has(k)) { acc.set(k, ys.map(() => [])); raw.set(k, []) }
    ys.forEach((h, i) => { const n = num(r[h]); if (!isNaN(n)) acc.get(k)[i].push(n) })
    const n0 = num(r[ys[0]]); if (!isNaN(n0)) raw.get(k).push(n0)
  })
  acc.forEach((a, k) => m.set(k, a.map(v => aggf(v, mode))))
  return { m, raw }
}
function fmtNum(v, f, dec) {
  if (v == null || isNaN(v)) return ''
  const nf = (x, d = dec) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x)
  if (f === 'plain') return String(+v.toFixed(dec))
  if (f === 'id') return nf(v)
  if (f === 'rp') return 'Rp ' + nf(v)
  if (f === 'pct') return nf(v) + '%'
  const [dv, u] = SH[f === 'rpshort' ? 'short' : f].find(([q]) => Math.abs(v) >= q) || [1, '']
  return (f === 'rpshort' ? 'Rp ' : '') + nf(v / dv) + u
}
const KD = {
  title: 'KPI', col: '', agg: 'sum', dcol: '', per: 'ym', basis: 'all', pick: '', cmp: 'prev', dmode: 'pct', nf: 'id', dec: 0, pre: '', suf: '', flt: [],
  tshow: true, tsize: 13, tcolor: '#777777', tweight: 500, titalic: false, talign: 'left',
  size: 40, fit: true, color: '#111111', weight: 600, italic: false, vfont: '', valign: 'left',
  sshow: true, sub: '', ssize: 12, scolor: '#777777', salign: 'left',
  dshow: true, dsize: 12, ucolor: '#16a34a', dcolor: '#dc2626', dalign: 'left', dtext: '',
  spark: true, sstyle: 'line', sn: 12, spcolor: '', sdot: true, sph: 36, target: 0, tbar: '', layout: 'stack'
}
const nk = k => { const al = k.align || 'left', cm = k.cmp === true ? 'prev' : k.cmp === false ? 'none' : k.cmp; return { ...KD, talign: al, valign: al, salign: al, dalign: al, ...k, cmp: cm || 'prev' } }
const mkKpi = nd => { const c = nd.h.find(h => nd.t[h] === 'angka') || nd.h[0]; return { ...KD, title: 'Total ' + c, col: c } }
const newKpiSheet = (nd, id, n) => ({ id, name: 'KPI ' + (n + 1), kind: 'kpi', k: mkKpi(nd), x: 24 + (n % 3) * 316, y: 24 + Math.floor(n / 3) * 246, w: 296, h: 230, s: { ...TS_BASE } })
function kpiCalc(k0, d) {
  const k = nk(k0)
  if (!d || !k.col) return null
  const rows = mkFd(d, k.flt || []).rows, f = v => fmtNum(v, k.nf, k.dec)
  const A = rs => k.agg === 'count' ? rs.filter(r => r[k.col] !== '' && r[k.col] != null).length : aggf(rs.map(r => num(r[k.col])).filter(v => !isNaN(v)), k.agg)
  const dc = k.dcol && d.h.includes(k.dcol) ? k.dcol : d.h.find(h => d.t[h] === 'tanggal')
  let series = []
  if (dc) {
    const g = new Map()
    rows.forEach(r => { const [l, o] = grp(r[dc], k.per); if (!g.has(l)) g.set(l, { o, rows: [] }); g.get(l).rows.push(r) })
    series = [...g.entries()].sort((a, b) => a[1].o - b[1].o).map(([l, e]) => ({ l, v: A(e.rows) }))
  }
  let ci = series.length - 1
  if (k.basis === 'pick' && k.pick) { const i = series.findIndex(q => q.l === k.pick); if (i >= 0) ci = i }
  const cur = ci >= 0 ? series[ci] : null
  let cmp = null
  if (cur && k.cmp === 'prev') cmp = series[ci - 1] || null
  if (cur && k.cmp === 'yoy') { const lb = cur.l.replace(/^\d{4}/, y => String(+y - 1)); cmp = series.find(q => q.l === lb) || null }
  const delta = cur && cmp && cmp.v !== 0 ? (cur.v - cmp.v) / Math.abs(cmp.v) * 100 : null
  const value = k.basis === 'all' || !cur ? A(rows) : cur.v
  const N = k.sn > 0 ? k.sn : series.length, sp = series.slice(Math.max(0, ci + 1 - N), ci + 1)
  const ag = (AGG[k.agg] || '').toLowerCase()
  let exp = k.basis === 'all' || !cur ? `Nilai utama: ${ag} ${k.col} dari semua ${rows.length} baris = ${k.pre}${f(value)}${k.suf}.` : `Nilai utama: ${ag} ${k.col} periode ${cur.l} = ${k.pre}${f(value)}${k.suf}.`
  if (k.cmp !== 'none' && dc) exp += delta != null ? ` Perbandingan: ${cur.l} (${f(cur.v)}) vs ${cmp.l} (${f(cmp.v)}).` : ' Perbandingan belum tersedia: periode pembanding tidak ditemukan atau bernilai 0.'
  if (k.cmp !== 'none' && !dc) exp += ' Perbandingan butuh kolom tanggal.'
  return { value, series, sp, cur, cmp, delta, dabs: cur && cmp ? cur.v - cmp.v : 0, exp }
}
function deltaText(k, c) {
  if (!c || c.delta == null) return ''
  const up = c.delta >= 0, p = fmtNum(Math.abs(c.delta), 'id', 1) + '%', a = fmtNum(Math.abs(c.dabs), k.nf, k.dec)
  const v = k.dmode === 'abs' ? a : k.dmode === 'both' ? `${a} (${p})` : p
  return `${up ? '▲' : '▼'} ${v} · ${(k.dtext || '{a} vs {b}').replace('{a}', c.cur.l).replace('{b}', c.cmp.l)}`
}
function Spark({ s, color, style, dot, h }) {
  const el = useRef(), [w, setW] = useState(200)
  useEffect(() => { const rs = () => setW(el.current.clientWidth || 200); rs(); const ro = new ResizeObserver(rs); ro.observe(el.current); return () => ro.disconnect() }, [])
  const mn = Math.min(...s), mx = Math.max(...s), r = mx - mn || 1, pd = 4, n = s.length
  const X = i => (n < 2 ? w / 2 : pd + i / (n - 1) * (w - 2 * pd)), Y = v => h - pd - (mx === mn ? 0.5 : (v - mn) / r) * (h - 2 * pd)
  const pts = s.map((v, i) => `${X(i)},${Y(v)}`).join(' '), bw = Math.max(2, (w - 2 * pd) / n * 0.65)
  return <div ref={el} style={{ width: '100%', height: h }}><svg width={w} height={h}>
    {style === 'bar' && s.map((v, i) => { const bh = Math.max(2, h - pd - Y(v)); return <rect key={i} x={X(i) - bw / 2} y={h - pd - bh} width={bw} height={bh} rx="1.5" fill={color} opacity={i === n - 1 ? 1 : 0.45} /> })}
    {style === 'area' && <polygon points={`${X(0)},${h - pd} ${pts} ${X(n - 1)},${h - pd}`} fill={color} opacity="0.18" />}
    {style !== 'bar' && <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />}
    {dot && style !== 'bar' && <circle cx={X(n - 1)} cy={Y(s[n - 1])} r="3.2" fill={color} />}
  </svg></div>
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const P2 = n => String(n).padStart(2, '0')
const PS = 100
function grp(v, mode) {
  let y, mo, da
  const m = String(v).match(/^(\d{4})[-\/](\d{1,2})(?:[-\/](\d{1,2}))?/)
  if (m) { y = +m[1]; mo = +m[2] - 1; da = +(m[3] || 1) } else { const t = new Date(v); if (isNaN(t)) return [v, 0]; y = t.getFullYear(); mo = t.getMonth(); da = t.getDate() }
  if (mode === 'y') return [String(y), y]
  if (mode === 'ym') return [y + '-' + P2(mo + 1), y * 12 + mo]
  if (mode === 'm') return [MON[mo], mo]
  if (mode === 'asli') return [y + '-' + P2(mo + 1) + '-' + P2(da), (y * 12 + mo) * 32 + da]
  return [P2(da) + ' ' + MON[mo], mo * 32 + da]
}
const quant = (a, p) => { const i = (a.length - 1) * p, lo = Math.floor(i); return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (i - lo) }

const THEMES = {
  minimal: { font: 'Poppins', bg: '#ffffff', textColor: '#444444', titleColor: '#111111', subColor: '#777777', legendColor: '#444444', axisColor: '#999999', gridColor: '#eeeeee', titleSize: 22, colors: PAL },
  laporan: { font: 'Georgia', bg: '#ffffff', textColor: '#333333', titleColor: '#1e3a5f', subColor: '#666666', legendColor: '#333333', axisColor: '#777777', gridColor: '#e5e7eb', titleSize: 20, colors: ['#1e3a5f', '#3b82f6', '#64748b', '#0ea5e9', '#94a3b8', '#475569', '#0369a1', '#7dd3fc', '#334155', '#60a5fa', '#1d4ed8', '#cbd5e1'] },
  presentasi: { font: 'Poppins', bg: '#ffffff', textColor: '#222222', titleColor: '#111111', subColor: '#555555', legendColor: '#222222', axisColor: '#555555', gridColor: '#f0f0f0', titleSize: 30, colors: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#06b6d4', '#a855f7'] },
  gelap: { font: 'Poppins', bg: '#171717', textColor: '#d4d4d4', titleColor: '#ffffff', subColor: '#a3a3a3', legendColor: '#d4d4d4', axisColor: '#737373', gridColor: '#2e2e2e', titleSize: 22, colors: ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#22d3ee', '#fb7185', '#a3e635', '#38bdf8', '#fb923c', '#2dd4bf', '#c084fc'] }
}
const THEME_NAMES = { minimal: 'Minimalis', laporan: 'Laporan', presentasi: 'Presentasi', gelap: 'Gelap' }
// rumus kolom hitung: [Kolom] + - * / ( ) angka. Hanya karakter aman yang diizinkan.
function evalExpr(expr, h) {
  const cols = [], tpl = expr.replace(/\[([^\]]+)\]/g, (_, c) => { cols.push(c); return '#' })
  if (!cols.length || !/^[\d\s+\-*\/().#]*$/.test(tpl) || cols.some(c => !h.includes(c))) return null
  const code = expr.replace(/\[([^\]]+)\]/g, (_, c) => `n(r[${JSON.stringify(c)}])`)
  try { const f = new Function('n', 'r', 'return (' + code + ')'); return r => f(num, r) } catch { return null }
}
function mkD(d0, calc, tov) {
  if (!d0) return null
  const h = [...d0.h], t = { ...d0.t }; let rows = d0.rows
  calc.forEach(c => { const f = evalExpr(c.expr, h); if (!f) return; rows = rows.map(r => { const v = f(r); return { ...r, [c.name]: Number.isFinite(v) ? v : '' } }); if (!h.includes(c.name)) h.push(c.name); t[c.name] = 'angka' })
  Object.entries(tov).forEach(([c, v]) => { if (t[c]) t[c] = v })
  return { h, t, rows }
}
function mkFd(d, flt) {
  if (!d || !flt.length) return d
  const fs = flt.map(f => (f.t === 'kat' ? { ...f, s: new Set(f.vals) } : f))
  return { ...d, rows: d.rows.filter(r => fs.every(f => {
    const v = r[f.col]
    if (f.t === 'kat') return f.s.has(v)
    if (f.t === 'num') { const n = num(v); return !isNaN(n) && (f.min === '' || n >= +f.min) && (f.max === '' || n <= +f.max) }
    const t = Date.parse(v); return !isNaN(t) && (!f.min || t >= Date.parse(f.min)) && (!f.max || t <= Date.parse(f.max))
  })) }
}
function mkView(fd, x, gmode) {
  if (!fd || !x || fd.t[x] !== 'tanggal' || gmode === 'asli') return fd
  const ord = new Map()
  const rows = fd.rows.map(r => { const [l, k] = grp(r[x], gmode); ord.set(l, k); return { ...r, [x]: l } })
  return { ...fd, rows, order: [...ord.entries()].sort((a, b) => a[1] - b[1]).map(e => e[0]) }
}
function mkPv(view, cby, x, ys, agg) {
  if (!view || !cby || cby === x || !ys.length) return null
  const y0 = ys[0], tot = new Map(), g = new Map()
  view.rows.forEach(r => { const n = num(r[y0]); if (!isNaN(n)) tot.set(r[cby], (tot.get(r[cby]) || 0) + n) })
  const top = [...tot.keys()].filter(v => v !== '' && v != null).sort((a, b) => tot.get(b) - tot.get(a)).slice(0, 12)
  view.rows.forEach(r => {
    if (!top.includes(r[cby])) return
    const n = num(r[y0]); if (!g.has(r[x])) g.set(r[x], new Map())
    const mm = g.get(r[x]); if (!mm.has(r[cby])) mm.set(r[cby], []); if (!isNaN(n)) mm.get(r[cby]).push(n)
  })
  const rows = [...g.entries()].map(([k, mm]) => { const o = { [x]: k }; top.forEach(v => (o[String(v)] = mm.has(v) ? aggf(mm.get(v), agg) : 0)); return o })
  const t = { [x]: view.t[x] }; top.forEach(v => (t[String(v)] = 'angka'))
  return { d: { h: [x, ...top.map(String)], t, rows, order: view.order }, ys: top.map(String) }
}
const DST = { tsize: 30, tcolor: '#111111', ssize: 14, scolor: '#666666', align: 'left', font: '' }
const KDEF = { align: 'left', tsize: 13, tcolor: '#777777', weight: 600, sub: '', pre: '', suf: '', border: '#e5e5e5', radius: 14 }
function scaleSt(st, f) {
  const S = v => Math.max(9, Math.round(v * f)), R = v => Math.round(v * f)
  return { ...st, titleSize: S(st.titleSize), subSize: S(st.subSize), textSize: S(st.textSize), legendSize: S(st.legendSize), lineWidth: Math.max(1, R(st.lineWidth)), xLs: S(st.xLs), yLs: S(st.yLs), xNs: S(st.xNs), yNs: S(st.yNs), xLw: R(st.xLw), yLw: R(st.yLw), m: { t: R(st.m.t), r: R(st.m.r), b: R(st.m.b), l: R(st.m.l) }, labels: st.labels.map(l => ({ ...l, size: S(l.size) })) }
}
function segs(text) {
  const out = [], f = { b: 0, i: 0, u: 0 }, re = /\[(\/?)([biu])\]/g
  const push = t => t && out.push({ t, b: f.b, i: f.i, u: f.u })
  let last = 0, m
  while ((m = re.exec(text))) { push(text.slice(last, m.index)); f[m[2]] = m[1] ? 0 : 1; last = re.lastIndex }
  push(text.slice(last)); return out
}
const RichText = ({ text }) => <>{segs(text).map((q, j) => <span key={j} style={{ fontWeight: q.b ? 700 : undefined, fontStyle: q.i ? 'italic' : undefined, textDecoration: q.u ? 'underline' : undefined }}>{q.t}</span>)}</>
function drawRich(g, text, x0, y0, W, o) {
  g.textBaseline = 'top'; g.textAlign = 'left'
  text.split('\n').forEach((line, li) => {
    const ss = segs(line), y = y0 + li * o.size * 1.2, fnt = q => `${q.i ? 'italic ' : ''}${q.b ? 700 : o.weight} ${o.size}px ${o.font}`
    const ws = ss.map(q => { g.font = fnt(q); return g.measureText(q.t).width }), tot = ws.reduce((a, b) => a + b, 0)
    let x = x0 + (o.align === 'center' ? (W - tot) / 2 : o.align === 'right' ? W - tot : 0)
    ss.forEach((q, j) => { g.font = fnt(q); g.fillStyle = o.color; g.fillText(q.t, x, y); if (q.u) g.fillRect(x, y + o.size * 1.05, ws[j], Math.max(1, o.size / 16)); x += ws[j] })
  })
}
function KpiStyle({ k, up }) {
  const K = nk(k), AL = { left: 'Kiri', center: 'Tengah', right: 'Kanan' }
  const al = key => <select value={K[key]} onChange={e => up({ [key]: e.target.value })}>{Object.entries(AL).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select>
  const wt = key => <select value={K[key]} onChange={e => up({ [key]: +e.target.value })}>{[300, 400, 500, 600, 700, 800].map(w => <option key={w} value={w}>{w}</option>)}</select>
  const ck = (key, l) => <label className="f"><input type="checkbox" checked={K[key]} onChange={e => up({ [key]: e.target.checked })} /> {l}</label>
  const tx = key => <input type="text" value={K[key]} onChange={e => up({ [key]: e.target.value })} />
  return <>
    <div className="sec"><b>Judul</b>{ck('tshow', 'Tampilkan')}
      <div className="row"><F l="Ukuran (px)"><Num v={K.tsize} min={8} max={40} on={v => up({ tsize: v })} /></F><F l="Warna"><Color v={K.tcolor} on={v => up({ tcolor: v })} /></F></div>
      <div className="row"><F l="Tebal">{wt('tweight')}</F><F l="Rata">{al('talign')}</F></div>{ck('titalic', 'Miring')}</div>
    <div className="sec"><b>Angka</b>
      <div className="row"><F l="Ukuran (px)"><Num v={K.size} min={12} max={140} on={v => up({ size: v })} /></F><F l="Warna"><Color v={K.color} on={v => up({ color: v })} /></F></div>
      {ck('fit', 'Otomatis menyesuaikan lebar kartu')}
      <div className="row"><F l="Tebal">{wt('weight')}</F><F l="Rata">{al('valign')}</F></div>
      <F l="Font"><select value={K.vfont} onChange={e => up({ vfont: e.target.value })}><option value="">Ikut chart</option>{FONTS.map(f => <option key={f}>{f}</option>)}</select></F>
      <div className="row"><F l="Awalan">{tx('pre')}</F><F l="Akhiran">{tx('suf')}</F></div>{ck('italic', 'Miring')}</div>
    <div className="sec"><b>Keterangan</b>{ck('sshow', 'Tampilkan')}<F l="Teks">{tx('sub')}</F>
      <div className="row"><F l="Ukuran (px)"><Num v={K.ssize} min={8} max={30} on={v => up({ ssize: v })} /></F><F l="Warna"><Color v={K.scolor} on={v => up({ scolor: v })} /></F></div><F l="Rata">{al('salign')}</F></div>
    <div className="sec"><b>Perbandingan</b>{ck('dshow', 'Tampilkan')}
      <div className="row"><F l="Ukuran (px)"><Num v={K.dsize} min={8} max={30} on={v => up({ dsize: v })} /></F><F l="Rata">{al('dalign')}</F></div>
      <div className="row"><F l="Warna naik"><Color v={K.ucolor} on={v => up({ ucolor: v })} /></F><F l="Warna turun"><Color v={K.dcolor} on={v => up({ dcolor: v })} /></F></div>
      <F l="Teks (pakai {a} periode utama, {b} pembanding)"><input type="text" placeholder="{a} vs {b}" value={K.dtext} onChange={e => up({ dtext: e.target.value })} /></F></div>
    <div className="sec"><b>Sparkline</b>{ck('spark', 'Tampilkan')}
      <div className="row"><F l="Gaya"><select value={K.sstyle} onChange={e => up({ sstyle: e.target.value })}><option value="line">Garis</option><option value="area">Area</option><option value="bar">Batang</option></select></F><F l="Periode terakhir (0 = semua)"><Num v={K.sn} max={500} on={v => up({ sn: v })} /></F></div>
      <div className="row"><F l="Warna"><Color v={K.spcolor || K.color} on={v => up({ spcolor: v })} /></F><F l="Tinggi (px)"><Num v={K.sph} min={16} max={200} on={v => up({ sph: v })} /></F></div>
      <div className="row">{ck('sdot', 'Titik akhir')}<button onClick={() => up({ spcolor: '' })}>Ikut warna angka</button></div></div>
    <div className="sec"><b>Target & tata letak</b>
      <div className="row"><F l="Target (0 = mati)"><Num v={K.target} max={1e12} on={v => up({ target: v })} /></F><F l="Warna bar"><Color v={K.tbar || K.color} on={v => up({ tbar: v })} /></F></div>
      <F l="Tata letak"><select value={K.layout} onChange={e => up({ layout: e.target.value })}><option value="stack">Vertikal</option><option value="split">Kiri-kanan (sparkline di kanan)</option></select></F></div>
  </>
}
const TS_BASE = { bg: '#ffffff', bw: 1, bc: '#e5e5e5', bs: 'solid', rad: 14, sh: false, sx: 0, sy: 4, sb: 16, sc: '#000000', sa: 15, pad: 0, op: 100 }
const DCV = { w: 0, h: 0, gap: 16, pad: 24 }
const TS = { bg: '#ffffff', bw: 1, bc: '#e5e5e5', bs: 'solid', rad: 14, sh: false, sx: 0, sy: 4, sb: 16, sc: '#000000', sa: 15, pad: 0, op: 100 }
const TSP = {
  polos: { n: 'Polos', s: { bw: 0, sh: false } },
  kartu: { n: 'Kartu', s: { bw: 1, bc: '#e5e5e5', sh: true, sx: 0, sy: 4, sb: 16, sc: '#000000', sa: 12 } },
  outline: { n: 'Outline', s: { bw: 2, bc: '#111111', bs: 'solid', sh: false } },
  tegas: { n: 'Bayangan tegas', s: { bw: 0, sh: true, sx: 0, sy: 10, sb: 30, sc: '#000000', sa: 28 } }
}
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a / 100})` }
function drawBox(g, s, x, y, w, h) {
  g.save(); g.globalAlpha = s.op / 100
  if (s.sh) { g.shadowColor = hexA(s.sc, s.sa); g.shadowBlur = s.sb; g.shadowOffsetX = s.sx; g.shadowOffsetY = s.sy }
  g.fillStyle = s.bg; g.beginPath(); g.roundRect(x, y, w, h, s.rad); g.fill(); g.restore()
  if (s.bw > 0 && s.bs !== 'none') {
    g.save(); g.globalAlpha = s.op / 100; g.strokeStyle = s.bc; g.lineWidth = s.bw
    g.setLineDash(s.bs === 'dashed' ? [s.bw * 3, s.bw * 2] : s.bs === 'dotted' ? [s.bw, s.bw * 2] : [])
    g.beginPath(); g.roundRect(x + s.bw / 2, y + s.bw / 2, w - s.bw, h - s.bw, Math.max(0, s.rad - s.bw / 2)); g.stroke(); g.restore()
  }
}
// relasi tabel: baris tabel "banyak" dicocokkan ke satu baris tabel "satu"; kolom tabel kedua ikut muncul sebagai Nama.kolom
function joinAll(tabs, main, rels) {
  const mt = tabs.find(t => t.id === main) || tabs[0]
  if (!mt) return null
  const h = [...mt.h], t = { ...mt.t }; let rows = mt.rows
  const joined = new Set([mt.id]), nm = id => tabs.find(q => q.id === id).name
  const col = (id, c) => (id === mt.id ? c : `${nm(id)}.${c}`)
  let go = true
  while (go) {
    go = false
    for (const r of rels) {
      if (!joined.has(r.from) || joined.has(r.to)) continue
      const tt = tabs.find(q => q.id === r.to), ft = col(r.from, r.fromCol)
      if (!tt || !h.includes(ft)) continue
      const idx = new Map(); tt.rows.forEach(x => { const k = String(x[r.toCol]); if (!idx.has(k)) idx.set(k, x) })
      const add = tt.h.filter(c => c !== r.toCol)
      add.forEach(c => { const n = `${tt.name}.${c}`; if (!h.includes(n)) h.push(n); t[n] = tt.t[c] })
      rows = rows.map(x => { const m = idx.get(String(x[ft])), o = { ...x }; add.forEach(c => { o[`${tt.name}.${c}`] = m ? m[c] : '' }); return o })
      joined.add(r.to); go = true
    }
  }
  return { h, t, rows }
}
function relStats(tabs, r) {
  const f = tabs.find(t => t.id === r.from), t = tabs.find(q => q.id === r.to)
  if (!f || !t || !f.rows.length) return 0
  const s = new Set(t.rows.map(x => String(x[r.toCol])))
  return Math.round(f.rows.filter(x => s.has(String(x[r.fromCol]))).length / f.rows.length * 100)
}
function suggestRels(tabs, rels) {
  const out = []
  tabs.forEach(A => tabs.forEach(B => {
    if (A.id === B.id) return
    B.h.forEach(bc => {
      const bv = B.rows.map(r => String(r[bc])), bs = new Set(bv)
      if (bs.size !== bv.length || bs.size < 2) return
      A.h.forEach(ac => {
        if (rels.some(r => r.from === A.id && r.fromCol === ac && r.to === B.id && r.toCol === bc)) return
        const av = [...new Set(A.rows.map(r => String(r[ac])))].filter(v => v !== '')
        if (av.length < 2) return
        const hit = av.filter(v => bs.has(v)).length / av.length
        if (hit >= 0.8) out.push({ from: A.id, fromCol: ac, to: B.id, toCol: bc, pct: Math.round(hit * 100), same: ac === bc })
      })
    })
  }))
  return out.sort((a, b) => b.same - a.same || b.pct - a.pct).slice(0, 4)
}
function tileBuild(d, c, w, h) {
  const fd = mkFd(d, c.flt || [])
  if (!d.h.includes(c.x)) return null
  const ys = c.ys.filter(y => d.t[y] === 'angka' && y !== c.x)
  if (!ys.length) return null
  const view = mkView(fd, c.x, c.gmode), pv = mkPv(view, c.cby, c.x, ys, c.st.agg)
  const ref = c.ref || { w: 900, h: 520 }, st2 = scaleSt(c.st, Math.max(0.7, Math.min(1.3, Math.min(w / ref.w, h / ref.h))))
  const r = buildOption(pv ? pv.d : view, pv ? pv.ys : ys, c.x, c.type, pv ? { ...st2, agg: 'sum' } : st2, { w, h }, { mv() {}, open() {} })
  if (r) r.o.backgroundColor = 'transparent'
  return r
}
const DR = {}
function ChartTile({ tid, cfg, d }) {
  const el = useRef(), ch = useRef(), [sz, setSz] = useState({ w: 400, h: 300 })
  useEffect(() => {
    const c = echarts.init(el.current); ch.current = c; DR[tid] = c
    const rs = () => { c.resize(); setSz({ w: c.getWidth(), h: c.getHeight() }) }; rs()
    const ro = new ResizeObserver(rs); ro.observe(el.current)
    return () => { ro.disconnect(); c.dispose(); delete DR[tid] }
  }, [])
  useEffect(() => { const o = d && cfg && tileBuild(d, cfg, sz.w, sz.h); o ? ch.current.setOption(o.o, true) : ch.current.clear() }, [d, cfg, sz])
  return <div ref={el} style={{ width: '100%', height: '100%' }} />
}
function KpiCard({ k: k0, c, font, onClick }) {
  const k = nk(k0), ff = (k.vfont || font) + ', sans-serif', up = c && c.delta != null && c.delta >= 0
  const T = k.tshow && <div className="kt" style={{ fontSize: k.tsize, color: k.tcolor, fontWeight: k.tweight, fontStyle: k.titalic ? 'italic' : 'normal', textAlign: k.talign }}>{k.title}</div>
  const V = <div className="kv" style={{ fontSize: k.fit ? `min(${k.size}px, 14cqw)` : k.size + 'px', color: k.color, fontWeight: k.weight, fontStyle: k.italic ? 'italic' : 'normal', textAlign: k.valign, fontFamily: ff }}>{c ? k.pre + fmtNum(c.value, k.nf, k.dec) + k.suf : '-'}</div>
  const S = k.sshow && <div className="ks" style={{ fontSize: k.ssize, color: k.scolor, textAlign: k.salign }}>{k.sub}</div>
  const D = k.dshow && k.cmp !== 'none' && <div className="kd" style={{ fontSize: k.dsize, color: up ? k.ucolor : k.dcolor, textAlign: k.dalign }}>{deltaText(k, c)}</div>
  const B = <div className="kb">
    {k.spark && c && c.sp.length > 1 && <Spark s={c.sp.map(q => q.v)} color={k.spcolor || k.color} style={k.sstyle} dot={k.sdot} h={k.sph} />}
    {k.target > 0 && c && <div className="kp"><div className="lb"><div style={{ width: Math.min(100, c.value / k.target * 100) + '%', background: k.tbar || k.color }} /></div><span>{fmtNum(c.value / k.target * 100, 'id', 0)}% dari target</span></div>}
  </div>
  return <div className={'kcard' + (k.layout === 'split' ? ' split' : '')} style={{ fontFamily: font + ', sans-serif' }} onClick={onClick}>
    {k.layout === 'split' ? <><div className="kl">{T}{V}{S}{D}</div><div className="kr">{B}</div></> : <>{T}{V}{S}{D}{B}</>}
  </div>
}
function KpiTile({ k, d, font }) {
  const c = useMemo(() => kpiCalc(k, d), [k, d])
  return <KpiCard k={k} c={c} font={font} onClick={() => {}} />
}
function drawKpi(g, k0, c, x0, y0, W, H, f, bare) {
  const k = nk(k0), pad = 16, split = k.layout === 'split', lw = split ? W / 2 - pad : W - 2 * pad, lx = x0 + pad
  const ff = k.vfont ? k.vfont + ', sans-serif' : f, ax = al => (al === 'center' ? lx + lw / 2 : al === 'right' ? lx + lw : lx)
  const txt = (s, al, font, color, y) => { g.textAlign = al; g.font = font; g.fillStyle = color; g.fillText(s, ax(al), y) }
  g.save(); g.textBaseline = 'top'
  if (!bare) drawBox(g, TS_BASE, x0, y0, W, H)
  let y = y0 + pad
  if (k.tshow) { txt(k.title, k.talign, `${k.titalic ? 'italic ' : ''}${k.tweight} ${k.tsize}px ${f}`, k.tcolor, y); y += k.tsize * 1.5 + 2 }
  const vs = k.fit ? Math.min(k.size, W * 0.14) : k.size
  txt(c ? k.pre + fmtNum(c.value, k.nf, k.dec) + k.suf : '-', k.valign, `${k.italic ? 'italic ' : ''}${k.weight} ${vs}px ${ff}`, k.color, y); y += vs * 1.1 + 2
  if (k.sshow) { txt(k.sub, k.salign, `400 ${k.ssize}px ${f}`, k.scolor, y); y += Math.max(16, k.ssize * 1.5) + 2 }
  if (k.dshow && k.cmp !== 'none') txt(deltaText(k, c), k.dalign, `400 ${k.dsize}px ${f}`, c && c.delta >= 0 ? k.ucolor : k.dcolor, y)
  const bx = split ? x0 + W / 2 + 8 : x0 + pad, bw = split ? W / 2 - pad - 8 : W - 2 * pad; let bot = y0 + H - pad
  if (k.target > 0 && c) { g.fillStyle = '#eee'; g.fillRect(bx, bot - 14, bw, 6); g.fillStyle = k.tbar || k.color; g.fillRect(bx, bot - 14, bw * Math.min(1, c.value / k.target), 6); g.textAlign = 'left'; g.font = `400 12px ${f}`; g.fillStyle = '#777'; g.fillText(`${fmtNum(c.value / k.target * 100, 'id', 0)}% dari target`, bx, bot - 2 - 0); bot -= 36 }
  if (k.spark && c && c.sp.length > 1) {
    const v = c.sp.map(q => q.v), n = v.length, mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1, h = k.sph, col = k.spcolor || k.color
    const X = i => bx + 4 + i / (n - 1) * (bw - 8), Y = q => bot - 4 - (mx === mn ? 0.5 : (q - mn) / r) * (h - 8)
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 2
    if (k.sstyle === 'bar') v.forEach((q, i) => { const b = Math.max(2, bot - 4 - Y(q)), w = Math.max(2, (bw - 8) / n * 0.65); g.globalAlpha = i === n - 1 ? 1 : 0.45; g.fillRect(X(i) - w / 2, bot - 4 - b, w, b) })
    else {
      g.beginPath(); v.forEach((q, i) => (i ? g.lineTo(X(i), Y(q)) : g.moveTo(X(i), Y(q))))
      if (k.sstyle === 'area') { g.save(); g.lineTo(X(n - 1), bot - 4); g.lineTo(X(0), bot - 4); g.closePath(); g.globalAlpha = 0.18; g.fill(); g.restore(); g.beginPath(); v.forEach((q, i) => (i ? g.lineTo(X(i), Y(q)) : g.moveTo(X(i), Y(q)))) }
      g.stroke(); if (k.sdot) { g.beginPath(); g.arc(X(n - 1), Y(v[n - 1]), 3.2, 0, 7); g.fill() }
    }
    g.globalAlpha = 1
  }
  g.restore()
}
function buildOption(d, ys, x, type, st, sz, cb) {
  if (!ys.length) return null
  const ff = st.font + ', sans-serif', pos = st.legendPos, M = st.m
  const base = { fontFamily: ff }
  const T = rich(st.title, { ...base, fontSize: st.titleSize, color: st.titleColor, fontWeight: 600 })
  const S = rich(st.subtitle, { ...base, fontSize: st.subSize, color: st.subColor })
  const lg = { top: { top: 50, left: 'center' }, bottom: { bottom: 8, left: 'center' }, left: { left: 8, top: 'middle', orient: 'vertical' }, right: { right: 8, top: 'middle', orient: 'vertical' } }[pos]
  const round = ROUND.includes(type)
  const o = {
    color: st.colors, backgroundColor: st.bg, animationDuration: 500,
    textStyle: { fontFamily: ff, fontSize: st.textSize, color: st.textColor },
    title: { text: T.text, subtext: S.text, left: st.titleAlign === 'center' ? 'center' : st.titleAlign === 'left' ? M.l : 'auto', right: st.titleAlign === 'right' ? M.r : 'auto', top: 14, triggerEvent: true, textStyle: { rich: T.rich }, subtextStyle: { rich: S.rich } },
    legend: { type: 'scroll', show: st.legend && type !== 'treemap', ...lg, textStyle: { fontFamily: ff, fontSize: st.legendSize, color: st.legendColor } },
    tooltip: { trigger: round || ['scatter', 'bubble', 'boxplot'].includes(type) ? 'item' : 'axis', valueFormatter: v => typeof v === 'number' ? fmtNum(v, st.nf, st.dec) : v },
    graphic: st.labels.map((l, i) => { const r = rich(l.text, { ...base, fontSize: l.size, color: l.color }); return { type: 'text', x: l.x / 100 * sz.w, y: l.y / 100 * sz.h, z: 100, draggable: true, cursor: 'move', style: { text: r.text, rich: r.rich }, onclick: () => cb.open(i), ondragend: function () { cb.mv(i, Math.max(0, Math.min(100, this.x / sz.w * 100)), Math.max(0, Math.min(100, this.y / sz.h * 100))) } } })
  }
  let rowsU = d.rows
  if (st.topn > 0) {
    const t0 = aggRows(rowsU, x, ys, st.agg).m, asc = st.sort === 'asc'
    const rank = [...t0.entries()].sort((a, b) => (asc ? a[1][0] - b[1][0] : b[1][0] - a[1][0])).map(e => e[0]), keep = new Set(rank.slice(0, st.topn))
    if (keep.size < rank.length) rowsU = st.others ? rowsU.map(r => (keep.has(r[x]) ? r : { ...r, [x]: 'Lainnya' })) : rowsU.filter(r => keep.has(r[x]))
  }
  const { m, raw } = aggRows(rowsU, x, ys, st.agg)
  let keys = [...m.keys()]
  if (st.sort === 'desc' || st.sort === 'asc') keys.sort((a, b) => (st.sort === 'desc' ? m.get(b)[0] - m.get(a)[0] : m.get(a)[0] - m.get(b)[0]))
  else if (st.sort === 'az') keys.sort((a, b) => String(a).localeCompare(String(b), 'id'))
  else if (d.order) keys = [...d.order.filter(k => m.has(k)), ...keys.filter(k => !d.order.includes(k))]
  else if (d.t[x] === 'tanggal') keys.sort((a, b) => Date.parse(a) - Date.parse(b))
  if (st.others && keys.includes('Lainnya')) keys = [...keys.filter(k => k !== 'Lainnya'), 'Lainnya']
  const col = i => keys.map(k => m.get(k)[i])
  const box = { left: M.l, right: M.r, top: M.t, bottom: M.b }
  const ax = { axisLine: { lineStyle: { color: st.axisColor } }, axisLabel: { color: st.textColor }, nameTextStyle: { color: st.textColor } }
  const split = { show: st.grid, lineStyle: { color: st.gridColor } }
  const cat = { type: 'category', data: keys, axisTick: { show: false }, name: st.xName, nameLocation: 'middle', nameGap: 46, ...ax }
  const val = { type: 'value', splitLine: split, name: st.yName, nameGap: 14, ...ax }
  let n = ys.length, names = ys
  if (type === 'scatter' || type === 'bubble') {
    const xnum = d.t[x] === 'angka', bub = type === 'bubble'
    const sz = ys[1] ? (xnum ? d.rows.map(r => num(r[ys[1]])) : col(1)) : []
    const mx = Math.max(1, ...sz.filter(v => !isNaN(v)))
    const mkS = (h, i) => ({
      name: h, type: 'scatter', symbolSize: bub ? v => (ys[1] ? 8 + Math.sqrt(Math.max(v[2], 0) / mx) * 40 : 18) : 9,
      data: xnum ? d.rows.map(r => [num(r[x]), num(r[h]), bub && ys[1] ? num(r[ys[1]]) : 0]).filter(p => !isNaN(p[0]) && !isNaN(p[1])) : keys.map(k => [k, m.get(k)[i], bub && ys[1] ? m.get(k)[1] : 0]), itemStyle: { opacity: bub ? .7 : 1 }
    })
    o.grid = { ...box, containLabel: true }
    o.xAxis = xnum ? { type: 'value', name: st.xName || x, nameLocation: 'middle', nameGap: 34, splitLine: split, ...ax } : cat
    o.yAxis = val
    o.series = bub ? [mkS(ys[0], 0)] : ys.map(mkS)
    if (bub) names = [ys[0]]
  } else if (round) {
    const data = keys.map((k, i) => ({ name: k, value: m.get(k)[0] }))
    n = keys.length; names = keys
    const common = { name: ys[0], ...box, data, label: { fontFamily: ff, color: st.textColor } }
    o.series = [type === 'treemap'
      ? { type: 'treemap', ...box, roam: false, breadcrumb: { show: false }, label: { fontFamily: ff, fontSize: st.textSize }, data: data.map((v, i) => ({ ...v, itemStyle: { color: st.colors[i % st.colors.length] } })) }
      : type === 'funnel' ? { type: 'funnel', ...common }
      : { type: 'pie', ...common, radius: type === 'doughnut' ? ['40%', '65%'] : type === 'rose' ? ['15%', '65%'] : '62%', roseType: type === 'rose' ? 'radius' : undefined, left: box.left, right: box.right, top: box.top, bottom: box.bottom }]
  } else if (type === 'radar') {
    o.radar = { indicator: keys.map(k => ({ name: k, max: (Math.max(...m.get(k)) * 1.1) || 1 })), center: ['50%', '55%'], axisName: { color: st.textColor } }
    o.series = [{ type: 'radar', data: ys.map((h, i) => ({ name: h, value: col(i) })) }]
  } else if (type === 'boxplot') {
    o.grid = { ...box, containLabel: true }; o.xAxis = cat; o.yAxis = val
    n = 1; names = [ys[0]]
    o.series = [{ name: ys[0], type: 'boxplot', data: keys.map(k => { const a = [...raw.get(k)].sort((p, q) => p - q); return a.length ? [a[0], quant(a, .25), quant(a, .5), quant(a, .75), a[a.length - 1]] : [0, 0, 0, 0, 0] }), itemStyle: { color: st.colors[0] + '33', borderColor: st.colors[0] } }]
  } else {
    o.grid = { ...box, containLabel: true }
    o.xAxis = type === 'hbar' ? { ...val, name: st.xName } : cat
    o.yAxis = type === 'hbar' ? { ...cat, nameLocation: 'end', name: st.yName, nameGap: 14 } : val
    o.series = ys.map((h, i) => {
      if (['bar', 'stack', 'hbar'].includes(type)) return { name: h, type: 'bar', data: col(i), stack: type === 'stack' ? 't' : undefined, itemStyle: { borderRadius: type === 'bar' ? [4, 4, 0, 0] : 0 } }
      return { name: h, type: 'line', smooth: type !== 'step', step: type === 'step' ? 'middle' : false, stack: type === 'sarea' ? 't' : undefined, data: col(i), lineStyle: { width: st.lineWidth }, areaStyle: type === 'area' || type === 'sarea' ? { opacity: .18 } : undefined, symbolSize: 6 }
    })
  }
  if (o.series) o.series.forEach((sr, i) => {
    const bl = sr.type === 'bar' || sr.type === 'line'
    if (st.dl && bl) sr.label = { show: true, position: type === 'hbar' ? 'right' : type === 'stack' || type === 'sarea' ? 'inside' : 'top', fontFamily: ff, fontSize: st.textSize, color: st.textColor, formatter: p => fmtNum(p.value, st.nf, st.dec) }
    if (st.dl && (sr.type === 'pie' || sr.type === 'funnel')) sr.label = { show: true, fontFamily: ff, color: st.textColor, formatter: p => `${p.name}: ${fmtNum(p.value, st.nf, st.dec)}` }
    if (i === 0 && st.ref !== 'none' && bl) sr.markLine = { silent: true, symbol: 'none', lineStyle: { color: st.refColor, type: 'dashed', width: 1.5 }, label: { color: st.refColor, fontFamily: ff, formatter: p => fmtNum(p.value, st.nf, st.dec) }, data: [st.ref === 'target' ? (type === 'hbar' ? { xAxis: st.refVal } : { yAxis: st.refVal }) : { type: st.ref }] }
  })
  const AX = (a, A) => {
    const isc = A.type === 'category' && keys.length <= 30, w0 = st[a + 'Lw'] || undefined
    const w = isc && a === 'x' && w0 ? Math.max(30, Math.min(w0, (sz.w - M.l - M.r) / keys.length - 8)) : w0
    return { axisLabel: { color: st[a + 'Lc'], fontSize: st[a + 'Ls'], fontWeight: st[a + 'Lb'] ? 700 : 400, fontFamily: ff, width: w, overflow: 'break', interval: isc ? 0 : 'auto', formatter: A.type === 'value' ? v => fmtNum(v, st.nf, st.dec) : undefined }, nameTextStyle: { color: st[a + 'Nc'], fontSize: st[a + 'Ns'], fontWeight: st[a + 'Nb'] ? 700 : 400, fontFamily: ff } }
  }
  if (o.xAxis) o.xAxis = { ...o.xAxis, ...AX('x', o.xAxis) }
  if (o.yAxis) o.yAxis = { ...o.yAxis, ...AX('y', o.yAxis) }
  return { o, n, names, info: type === 'scatter' || type === 'bubble' ? null : { keys, vals: keys.map(k => m.get(k)[0]) } }
}

const F = ({ l, children }) => <label className="f"><span>{l}</span>{children}</label>
const Num = ({ v, on, min = 0, max = 999 }) => <input type="number" value={v} min={min} max={max} onChange={e => on(Math.min(max, Math.max(min, +e.target.value || 0)))} />
const Color = ({ v, on }) => (
  <span className="col">
    <input type="color" value={v} onChange={e => on(e.target.value)} />
    <input key={v} defaultValue={v} onChange={e => /^#[0-9a-f]{6}$/i.test(e.target.value) && on(e.target.value)} />
  </span>
)
function RichInput({ v, on, rows = 2 }) {
  const ta = useRef()
  const wrap = t => {
    const e = ta.current, a = e.selectionStart, b = e.selectionEnd
    if (a === b) return // tidak ada teks yang diblok: tidak ada yang berubah
    on(v.slice(0, a) + `[${t}]` + v.slice(a, b) + `[/${t}]` + v.slice(b))
  }
  const clear = () => { const e = ta.current, a = e.selectionStart, b = e.selectionEnd; if (a !== b) on(v.slice(0, a) + v.slice(a, b).replace(/\[\/?[biu]\]/g, '') + v.slice(b)) }
  return (
    <div>
      <div className="tb">
        {[['b', 'B', 700, 'normal'], ['i', 'I', 400, 'italic'], ['u', 'U', 400, 'normal']].map(([t, l, w, s]) => <button key={t} onMouseDown={e => { e.preventDefault(); wrap(t) }} style={{ fontWeight: w, fontStyle: s, textDecoration: t === 'u' ? 'underline' : 'none' }}>{l}</button>)}
        <button onMouseDown={e => { e.preventDefault(); clear() }}>Hapus format</button>
      </div>
      <textarea ref={ta} rows={rows} value={v} onChange={e => on(e.target.value)} />
    </div>
  )
}

const NAMES = { title: 'Judul & subjudul', legend: 'Legend', axis: 'Sumbu', color: 'Warna', label: 'Label', filter: 'Filter data', cols: 'Kolom & tipe', ref: 'Label data & garis', source: 'Tempel / link data', export: 'Export & simpan', kstyle: 'Gaya kartu KPI', dtitle: 'Judul dashboard', rel: 'Tabel & relasi', tstyle: 'Gaya tile' }
const FPS = {}
function Floating({ name, z, title, onClose, onFocus, children }) {
  const idx = Object.keys(NAMES).indexOf(name) % 5
  const [p, setP] = useState(() => FPS[name] || { x: Math.max(20, window.innerWidth - 400 - idx * 44), y: 80 + idx * 44 })
  const down = e => {
    const sx = e.clientX - p.x, sy = e.clientY - p.y
    const mv = ev => { FPS[name] = { x: Math.max(0, ev.clientX - sx), y: Math.max(0, ev.clientY - sy) }; setP(FPS[name]) }
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  return <div className={'float' + (name === 'rel' || name === 'kstyle' ? ' w2' : '')} style={{ left: p.x, top: p.y, zIndex: z }} onMouseDown={onFocus}><div className="fh" onMouseDown={down}><b>{title}</b><button onClick={onClose}>×</button></div><div className="fb">{children}</div></div>
}

export default function App() {
  const nameRef = useRef(''), [tabs, setTabs] = useState([]), [main, setMain] = useState(null), [rels, setRels] = useState([]), [x, setX] = useState(null), [ysel, setYsel] = useState(new Set())
  const [type, setType] = useState('bar'), [st, setSt] = useState(DEF), [pops, setPops] = useState([])
  const [ld, setLd] = useState(null), [fmt, setFmt] = useState('png'), [scale, setScale] = useState(2), [sz, setSz] = useState({ w: 800, h: 520 }), [adding, setAdding] = useState(false), [selL, setSelL] = useState(0), [showTable, setShowTable] = useState(true), [sw, setSw] = useState(340), [page, setPage] = useState(0), [gmode, setGmode] = useState('asli'), [mode, setMode] = useState('chart'), [sheets, setSheets] = useState([]), [asheet, setAsheet] = useState(null), [ksel, setKsel] = useState(null)
  const el = useRef(), chart = useRef(), addRef = useRef(false)
  const [flt, setFlt] = useState([]), [cby, setCby] = useState(''), [calc, setCalc] = useState([]), [tov, setTov] = useState({}), [zm, setZm] = useState({}), [hv, setHv] = useState(0)
  const [cn, setCn] = useState(''), [ce, setCe] = useState(''), [cerr, setCerr] = useState(''), [paste, setPaste] = useState(''), [url, setUrl] = useState(''), [esz, setEsz] = useState('auto'), [cw, setCw] = useState(1200), [ch, setCh] = useState(800)
  const H = useRef({ s: [], i: -1 }), lock = useRef(0)
  const [tiles, setTiles] = useState([]), [dsel, setDsel] = useState(null), [dtitle, setDt] = useState('Dashboard'), [dsub, setDs] = useState(''), [dbg, setDbg] = useState('#f5f6fa'), [dst, setDst] = useState(DST), [dcv, setDcv] = useState(DCV), [rb, setRb] = useState({ a: '', ac: '', b: '', bc: '' })
  const focusPop = n => setZm(m => ({ ...m, [n]: Math.max(20, ...Object.values(m)) + 1 }))
  const setPop = n => { setPops(a => (a.includes(n) ? a : [...a, n])); focusPop(n) }
  const togPop = n => (pops.includes(n) ? setPops(a => a.filter(q => q !== n)) : setPop(n))
  const closePop = n => setPops(a => a.filter(q => q !== n))
  const d0 = useMemo(() => joinAll(tabs, main, rels), [tabs, main, rels])
  const setD = nd => { setTabs(nd ? [{ id: 't1', name: nameRef.current || 'Data', ...nd }] : []); setMain(nd ? 't1' : null); setRels([]) }
  const d = useMemo(() => mkD(d0, calc, tov), [d0, calc, tov])
  const fd = useMemo(() => mkFd(d, flt), [d, flt])
  useEffect(() => {
    if (d && x && !d.h.includes(x)) { const nx = d.h.find(c => d.t[c] !== 'angka') || d.h[0]; setX(nx); setYsel(new Set(d.h.filter(c => c !== nx && d.t[c] === 'angka'))); setFlt([]); setCby('') }
  }, [d])
  const set = (k, v) => setSt(s => ({ ...s, [k]: v })), setM = (k, v) => setSt(s => ({ ...s, m: { ...s.m, [k]: v } }))
  const ys = d ? d.h.filter(h => ysel.has(h) && h !== x && d.t[h] === 'angka') : []
  const rec = d ? recommend(d, x, ys.length) : { list: [], why: '' }
  const view = useMemo(() => mkView(fd, x, gmode), [fd, x, gmode])
  const pv = useMemo(() => mkPv(view, cby, x, ys, st.agg), [view, cby, x, ysel, st.agg])
  const cb = useMemo(() => ({ mv: (i, x, y) => setSt(s => ({ ...s, labels: s.labels.map((l, j) => (j === i ? { ...l, x, y } : l)) })), open: i => { setSelL(i); setPop('label') } }), [])
  const built = useMemo(() => d && buildOption(pv ? pv.d : view, pv ? pv.ys : ys, x, type, pv ? { ...st, agg: 'sum' } : st, sz, cb), [view, pv, x, ysel, type, st, sz, cb])
  const numCols = (dd, xx) => dd.h.filter(c => c !== xx && dd.t[c] === 'angka')

  const load = (h, rows) => {
    const nd = mk(h, rows), nx = h.find(c => nd.t[c] !== 'angka') || h[0], yy = numCols(nd, nx)
    setD(nd); setX(nx); setYsel(new Set(yy)); setPage(0); setGmode('asli'); setTiles([]); setDsel(null); setFlt([]); setCby(''); setCalc([]); setTov({}); setSheets([{ id: 's1', name: 'Sheet 1', kind: 'chart', cfg: null }, newKpiSheet(nd, 'k1', 0)]); setAsheet('s1'); setKsel('k1'); setType(recommend(nd, nx, yy.length).list[0] || 'bar')
  }
  const parseJson = t => {
    let j; try { j = JSON.parse(t) } catch { return alert('File JSON tidak valid.') }
    if (j && ((j.rows && j.h) || j.tabs)) {
      if (j.tabs) { const f0 = j.tabs.find(t => t.id === j.main) || j.tabs[0]; load(f0.h, f0.rows); setTabs(j.tabs.map(t => ({ ...t, ...mk(t.h, t.rows) }))); setMain(f0.id); setRels(j.rels || []) } else load(j.h, j.rows); applyProject(j)
      if (j.dash) { setDt(j.dash.dtitle || 'Dashboard'); setDs(j.dash.dsub || ''); setDbg(j.dash.dbg || '#f5f6fa'); if (j.dash.dst) setDst({ ...DST, ...j.dash.dst }); if (j.dash.dcv) setDcv({ ...DCV, ...j.dash.dcv }) }
      return
    }
    const sc = j && (j.cfg || (j.st && j.x ? j : null) || (j.x && j.style ? { ...j, st: j.style } : null))
    if (sc) {
      if (!d) return alert('Belum ada data. Muat data dulu, atau buka file proyek yang berisi data.')
      if (!d.h.includes(sc.x) && !(sc.calc || []).some(q => q.name === sc.x)) return alert('Kolom di pengaturan ini tidak ada di data saat ini.')
      return restore(sc)
    }
    const arr = Array.isArray(j) ? j : j && Array.isArray(j.data) ? j.data : null
    if (!arr || !arr.length || typeof arr[0] !== 'object') return alert('Format JSON tidak dikenali. Pakai array objek, file proyek, atau file pengaturan.')
    const h = [...new Set(arr.flatMap(o => Object.keys(o)))]
    load(h, arr.map(o => Object.fromEntries(h.map(k => [k, o[k] == null ? '' : typeof o[k] === 'object' ? JSON.stringify(o[k]) : String(o[k])]))))
  }
  const parse = text => {
    if (/^\s*[\[{]/.test(text)) return parseJson(text)
    const r = Papa.parse(text.trim(), { header: true, skipEmptyLines: true })
    if (!r.meta.fields || r.meta.fields.length < 2 || !r.data.length) return alert('CSV tidak terbaca. Pastikan baris pertama adalah header.')
    const n = r.data.length, dur = Math.min(6000, 600 + n * 4), t0 = Date.now()
    setLd({ p: 0, n })
    const id = setInterval(() => {
      const p = Math.min(100, ((Date.now() - t0) / dur) * 100); setLd({ p, n })
      if (p >= 100) { clearInterval(id); setLd(null); load(r.meta.fields, r.data) }
    }, 50)
  }
  const swap = () => {
    const v = view, { m } = aggRows(view.rows, x, ys, st.agg)
    let keys = [...m.keys()]
    if (v.order) keys = v.order.filter(k => m.has(k)); else if (d.t[x] === 'tanggal') keys.sort((a, b) => Date.parse(a) - Date.parse(b))
    load([x, ...keys], ys.map((h, i) => { const o = { [x]: h }; keys.forEach(k => (o[k] = m.get(k)[i])); return o }))
  }
  const setY = (h, on) => setYsel(s => { const n = new Set(s); on ? n.add(h) : n.delete(h); return n })
  const ksh = sheets.find(q => q.id === ksel && q.kind === 'kpi'), ksheets = sheets.filter(q => q.kind === 'kpi')
  const upSheet = (id, q) => setSheets(a => a.map(o => (o.id === id ? { ...o, ...q } : o)))
  const upKpi = (id, q) => setSheets(a => a.map(o => (o.id === id ? { ...o, k: { ...o.k, ...q } } : o)))
  const cf = mode === 'kpi' && ksh ? (ksh.k.flt || []) : flt
  const setCf = v => { const nv = typeof v === 'function' ? v(cf) : v; if (mode === 'kpi' && ksh) upKpi(ksh.id, { flt: nv }); else setFlt(nv) }
  const defaultCfg = () => { const nx = d.h.find(c => d.t[c] !== 'angka') || d.h[0], yy = d.h.filter(c => c !== nx && d.t[c] === 'angka'); return { x: nx, ys: yy, type: recommend(d, nx, yy.length).list[0] || 'bar', st: { ...DEF, font: st.font }, gmode: 'asli', flt: [], cby: '' } }
  const selectSheet = id => { const q = sheets.find(o => o.id === id); if (!q) return; if (q.kind === 'chart') { restore(q.cfg || defaultCfg()); setAsheet(id) } else setKsel(id) }
  const newSheet = () => { const id = nid(), cfg = defaultCfg(); setSheets(a => [...a, { id, name: 'Sheet ' + (a.filter(o => o.kind === 'chart').length + 1), kind: 'chart', cfg }]); restore(cfg); setAsheet(id) }
  const addKpi = () => { const id = nid(), n = ksheets.length; setSheets(a => [...a, newKpiSheet(d, id, n)]); setKsel(id) }
  const dupSheet = id => {
    const q = sheets.find(o => o.id === id), id2 = nid(), c = JSON.parse(JSON.stringify(q)); c.id = id2; c.name = q.name + ' (salinan)'
    if (q.kind === 'kpi') { c.x = (q.x || 0) + 24; c.y = (q.y || 0) + 24 }
    setSheets(a => [...a, c]); if (q.kind === 'chart') { restore(c.cfg || defaultCfg()); setAsheet(id2) } else setKsel(id2)
  }
  const delSheet = id => {
    const q = sheets.find(o => o.id === id), left = sheets.filter(o => o.id !== id)
    setSheets(left); setTiles(a => a.filter(t => t.sheet !== id)); setDsel(null)
    if (q.kind === 'chart' && id === asheet) { const nx = left.find(o => o.kind === 'chart'); if (nx) { restore(nx.cfg || defaultCfg()); setAsheet(nx.id) } }
    if (q.kind === 'kpi' && id === ksel) setKsel((left.find(o => o.kind === 'kpi') || {}).id || null)
  }
  const renameSheet = id => { const q = sheets.find(o => o.id === id), n = window.prompt('Nama sheet', q.name); if (n && n.trim()) upSheet(id, { name: n.trim() }) }
  const tidyKpi = () => setSheets(a => { let x = 24, y = 24, rh = 0, c = 0; return a.map(o => { if (o.kind !== 'kpi') return o; if (c === 3) { c = 0; x = 24; y += rh + 16; rh = 0 } const r = { ...o, x, y }; x += o.w + 16; rh = Math.max(rh, o.h); c++; return r }) })
  const kMove = (e, q) => {
    e.preventDefault(); e.stopPropagation(); setKsel(q.id)
    const sx = e.clientX, sy = e.clientY, x0 = q.x, y0 = q.y
    const mv = ev => upSheet(q.id, { x: Math.max(0, Math.round(x0 + ev.clientX - sx)), y: Math.max(0, Math.round(y0 + ev.clientY - sy)) })
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  const kResize = (e, q, mode2) => {
    e.preventDefault(); e.stopPropagation(); setKsel(q.id)
    const sx = e.clientX, sy = e.clientY, w0 = q.w, h0 = q.h
    const mv = ev => { const u = {}; if (mode2.includes('w')) u.w = Math.max(120, Math.round(w0 + ev.clientX - sx)); if (mode2.includes('h')) u.h = Math.max(80, Math.round(h0 + ev.clientY - sy)); upSheet(q.id, u) }
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  const exportKpi = () => {
    const ks = ksheets, S = 2, mx = Math.max(...ks.map(o => o.x + o.w)) + 24, my = Math.max(...ks.map(o => o.y + o.h)) + 24
    const cv = document.createElement('canvas'); cv.width = mx * S; cv.height = my * S
    const g = cv.getContext('2d'); g.scale(S, S); g.fillStyle = '#fff'; g.fillRect(0, 0, mx, my)
    ks.forEach(o => { const q = { ...TS, ...o.s }, pd = q.pad + (q.bs !== 'none' ? q.bw : 0); drawBox(g, q, o.x, o.y, o.w, o.h); drawKpi(g, o.k, kpiCalc(o.k, d), o.x + pd, o.y + pd, o.w - 2 * pd, o.h - 2 * pd, st.font + ', sans-serif', true) })
    save(cv.toDataURL('image/png'), 'kpi.png')
  }
  const clear = () => { setSheets([]); setAsheet(null); setKsel(null); setD(null); setX(null); setYsel(new Set()); setFlt([]); setCby(''); setCalc([]); setTov({}); document.getElementById('f').value = '' }
  const startRz = e => {
    e.preventDefault()
    const mv = ev => setSw(Math.min(640, Math.max(220, ev.clientX)))
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  const drag = (e, h) => e.dataTransfer.setData('col', h)
  const dropX = e => { e.preventDefault(); e.stopPropagation(); const h = e.dataTransfer.getData('col'); if (h) setX(h) }
  const dropY = e => { e.preventDefault(); e.stopPropagation(); const h = e.dataTransfer.getData('col'); if (h && d.t[h] === 'angka' && h !== x) setY(h, true) }

  useEffect(() => {
    const c = echarts.init(el.current); chart.current = c
    c.on('click', p => p.componentType === 'title' && setPop('title'))
    c.getZr().on('click', e => {
      if (!addRef.current) return
      const w = c.getWidth(), h = c.getHeight()
      setSt(s => ({ ...s, labels: [...s.labels, { text: 'Label baru', x: e.offsetX / w * 100, y: e.offsetY / h * 100, size: 14, color: '#333333' }] }))
      setAdding(false); setSelL(-1); setPop('label')
    })
    const rs = () => { c.resize(); setSz({ w: c.getWidth(), h: c.getHeight() }) }; rs(); const ro = new ResizeObserver(rs); ro.observe(el.current)
    return () => { ro.disconnect(); c.dispose() }
  }, [])
  useEffect(() => { addRef.current = adding; el.current.style.cursor = adding ? 'crosshair' : '' }, [adding])
  useEffect(() => { built ? chart.current.setOption(built.o, true) : chart.current.clear() }, [built])

  const save = (url, name) => { const a = document.createElement('a'); a.href = url; a.download = name; a.click() }
  const eo = (w, h) => buildOption(pv ? pv.d : view, pv ? pv.ys : ys, x, type, pv ? { ...st, agg: 'sum' } : st, { w, h }, cb).o
  const exportAs = () => {
    if (fmt === 'csv') return saveText(Papa.unparse(fd.rows, { columns: [x, ...ys] }), 'text/csv', 'data.csv')
    const [w, h] = esz === 'auto' ? [sz.w, sz.h] : esz === 'custom' ? [cw, ch] : esz.split('x').map(Number)
    const o = esz === 'auto' ? built.o : eo(w, h)
    if (fmt === 'svg') { const c = echarts.init(null, null, { renderer: 'svg', ssr: true, width: w, height: h }); c.setOption({ ...o, animation: false }); const sv = c.renderToSVGString(); c.dispose(); return save('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sv), 'chart.svg') }
    const ty = fmt === 'jpg' ? 'jpeg' : 'png'
    if (esz === 'auto') return save(chart.current.getDataURL({ type: ty, pixelRatio: scale, backgroundColor: st.bg }), 'chart.' + fmt)
    const div = document.createElement('div'); div.style.cssText = `position:fixed;left:-99999px;width:${w}px;height:${h}px`; document.body.appendChild(div)
    const c = echarts.init(div, null, { width: w, height: h }); c.setOption({ ...o, animation: false })
    save(c.getDataURL({ type: ty, pixelRatio: 1, backgroundColor: st.bg }), 'chart.' + fmt); c.dispose(); div.remove()
  }
  const cfg = { x, ys: [...ysel], type, st, gmode, flt, cby }, cj = JSON.stringify(cfg)
  const saveProject = () => saveText(JSON.stringify({ v: 5, tabs: tabs.map(({ id, name, h, rows }) => ({ id, name, h, rows })), main, rels, calc, tov, sheets, asheet, ksel, tiles, dash: { dtitle, dsub, dbg, dst, dcv } }), 'application/json', 'proyek-chart.json')
  const restore = c => { setX(c.x); setYsel(new Set(c.ys)); setType(c.type); setSt({ ...DEF, ...c.st }); setGmode(c.gmode || 'asli'); setFlt(c.flt || []); setCby(c.cby || ''); if (c.calc) setCalc(c.calc); if (c.tov) setTov(c.tov) }
  const saveText = (txt, mime, name) => { const u = URL.createObjectURL(new Blob([txt], { type: mime })); save(u, name); setTimeout(() => URL.revokeObjectURL(u), 1500) }
  const undo = () => { const h = H.current; if (h.i > 0) { h.i--; lock.current = Date.now() + 700; restore(JSON.parse(h.s[h.i])); setHv(v => v + 1) } }
  const redo = () => { const h = H.current; if (h.i < h.s.length - 1) { h.i++; lock.current = Date.now() + 700; restore(JSON.parse(h.s[h.i])); setHv(v => v + 1) } }
  useEffect(() => { H.current = { s: [], i: -1 } }, [d0, asheet])
  useEffect(() => {
    if (!d0) return
    const t = setTimeout(() => { const h = H.current; if (Date.now() < lock.current || h.s[h.i] === cj) return; h.s = [...h.s.slice(0, h.i + 1), cj].slice(-60); h.i = h.s.length - 1; setHv(v => v + 1) }, 350)
    return () => clearTimeout(t)
  }, [cj, d0])
  useEffect(() => {
    const f = e => { if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || !(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() } else if (k === 'y') { e.preventDefault(); redo() } }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  })
  useEffect(() => {
    const f = e => { if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return; const t = e.clipboardData.getData('text'); if (t && t.includes('\n') && /[\t,;]/.test(t)) parse(t) }
    document.addEventListener('paste', f); return () => document.removeEventListener('paste', f)
  })
  const sd = (k, v) => setDst(o => ({ ...o, [k]: v }))
  const autoLayout = () => setTiles(all => {
    const ts = all.filter(t => !t.fl), out = []; let i = 0
    while (i < ts.length) {
      if (ts[i].kind === 'kpi') { let j = i; while (j < ts.length && ts[j].kind === 'kpi' && j - i < 4) j++; for (let q = i; q < j; q++) out.push({ ...ts[q], span: 12 / (j - i), h: 190 }); i = j }
      else if (ts[i + 1] && ts[i + 1].kind === 'chart') { out.push({ ...ts[i], span: 6, h: 360 }, { ...ts[i + 1], span: 6, h: 360 }); i += 2 }
      else { out.push({ ...ts[i], span: 12, h: 380 }); i++ }
    }
    return [...out, ...all.filter(t => t.fl)]
  })
  const startResize = (e, t, mode) => {
    e.preventDefault(); e.stopPropagation(); setDsel(t.id)
    const gap = dcv.gap, cw = (document.querySelector('.dgrid').clientWidth - gap * 11) / 12
    const sx = e.clientX, sy = e.clientY, sh = t.h, w0 = document.getElementById('tile-' + t.id).getBoundingClientRect().width
    const mv = ev => {
      const q = {}
      if (mode.includes('w')) { if (t.fl) q.w = Math.max(80, Math.round(w0 + ev.clientX - sx)); else q.span = Math.max(2, Math.min(12, Math.round((w0 + ev.clientX - sx + gap) / (cw + gap)))) }
      if (mode.includes('h')) q.h = t.fl ? Math.max(60, Math.round(sh + ev.clientY - sy)) : Math.max(120, Math.min(1000, Math.round((sh + ev.clientY - sy) / 10) * 10))
      setTiles(a => a.map(o => (o.id === t.id ? { ...o, ...q } : o)))
    }
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  const nid = () => Math.random().toString(36).slice(2, 8)
  const addTile = sid => {
    const q = sheets.find(o => o.id === sid); if (!q) return
    const id = nid(), kpi = q.kind === 'kpi'
    setTiles(a => [...a, { id, sheet: sid, kind: q.kind, span: kpi ? 3 : 6, h: kpi ? Math.max(q.h || 230, 120) : 360, s: kpi ? { ...TS, ...(q.s || {}) } : { ...TS, bg: (q.cfg && q.cfg.st.bg) || TS.bg } }]); setDsel(id)
  }
  const editTile = t => { selectSheet(t.sheet); setMode(t.kind === 'kpi' ? 'kpi' : 'chart') }
  useEffect(() => {
    if (!d0 || !asheet) return
    setSheets(a => a.map(o => (o.id === asheet && o.kind === 'chart' ? { ...o, cfg: { ...JSON.parse(cj), ref: sz.w > 200 && sz.h > 200 ? { w: sz.w, h: sz.h } : (o.cfg && o.cfg.ref) || { w: 900, h: 520 } } } : o)))
  }, [cj, asheet, sz.w, sz.h])
  const applyProject = j => {
    if (j.calc) setCalc(j.calc); if (j.tov) setTov(j.tov)
    let sh = j.sheets, tl = j.tiles || [], ac = j.asheet
    if (!sh) {
      sh = []; let n = 0
      if (j.cfg) { sh.push({ id: 's1', name: 'Sheet 1', kind: 'chart', cfg: j.cfg }); ac = 's1' }
      ;(j.kpis || []).forEach((k, i) => sh.push({ id: 'k' + i, name: 'KPI ' + (i + 1), kind: 'kpi', k, x: 24 + (i % 3) * 316, y: 24 + Math.floor(i / 3) * 246, w: 296, h: 230, s: { ...TS_BASE } }))
      tl = tl.map(t => { if (t.sheet) return t; const id = 'm' + n++; sh.push(t.kind === 'kpi' ? { id, name: t.k.title, kind: 'kpi', k: { ...t.k, flt: t.flt || [] }, x: 24, y: 24, w: 296, h: 230, s: { ...TS_BASE } } : { id, name: 'Chart ' + n, kind: 'chart', cfg: t.cfg }); return { ...t, sheet: id } })
    }
    if (!sh.some(o => o.kind === 'chart')) sh = [...sh, { id: 's0', name: 'Sheet 1', kind: 'chart', cfg: null }]
    setSheets(sh); ac = ac && sh.some(o => o.id === ac) ? ac : sh.find(o => o.kind === 'chart').id; setAsheet(ac)
    const cs = sh.find(o => o.id === ac); if (cs && cs.cfg) restore(cs.cfg)
    setKsel(j.ksel && sh.some(o => o.id === j.ksel) ? j.ksel : (sh.find(o => o.kind === 'kpi') || {}).id || null)
    setTiles(tl.map(t => (j.v >= 3 ? t : { ...t, span: Math.min(12, (t.span || 3) * 2) })))
  }
  const delTile = id => { setTiles(a => a.filter(q => q.id !== id)); setDsel(null) }
  const dupTile = t => setTiles(a => { const i = a.findIndex(q => q.id === t.id), n = [...a]; n.splice(i + 1, 0, { ...t, id: nid(), x: (t.x || 0) + 24, y: (t.y || 0) + 24 }); return n })
  const moveTile = (a, b) => setTiles(ts => { const i = ts.findIndex(q => q.id === a), j = ts.findIndex(q => q.id === b); if (i < 0 || j < 0 || i === j) return ts; const n = [...ts], [it] = n.splice(i, 1); n.splice(j, 0, it); return n })
  const moveBy = (id, dl) => setTiles(ts => { const i = ts.findIndex(q => q.id === id), j = i + dl; if (j < 0 || j >= ts.length) return ts; const n = [...ts]; [n[i], n[j]] = [n[j], n[i]]; return n })
  const exportDash = async () => {
    const root = document.getElementById('dash'), R = root.getBoundingClientRect(), S = 2, f = st.font + ', sans-serif'
    const cv = document.createElement('canvas'); cv.width = R.width * S; cv.height = R.height * S
    const g = cv.getContext('2d'); g.scale(S, S); g.fillStyle = dbg; g.fillRect(0, 0, R.width, R.height); g.textBaseline = 'top'
    const hy = root.querySelector('.dh').getBoundingClientRect().top - R.top, ff2 = (dst.font || st.font) + ', sans-serif'
    drawRich(g, dtitle, 24, hy, R.width - 48, { size: dst.tsize, color: dst.tcolor, weight: 600, font: ff2, align: dst.align })
    if (dsub) drawRich(g, dsub, 24, hy + dtitle.split('\n').length * dst.tsize * 1.2 + 4, R.width - 48, { size: dst.ssize, color: dst.scolor, weight: 400, font: ff2, align: dst.align })
    const order = [...tiles.filter(t => !t.fl), ...tiles.filter(t => t.fl).sort((a, b) => (a.z || 0) - (b.z || 0))]
    for (const t of order) {
      const r = document.getElementById('tile-' + t.id).getBoundingClientRect(), x0 = r.left - R.left, y0 = r.top - R.top, sy = { ...TS, ...t.s }, pd = sy.pad + (sy.bs !== 'none' ? sy.bw : 0)
      drawBox(g, sy, x0, y0, r.width, r.height)
      g.save(); g.globalAlpha = sy.op / 100
      const shx = sheets.find(q => q.id === t.sheet)
      if (t.kind === 'kpi') { if (shx) drawKpi(g, shx.k, kpiCalc(shx.k, d), x0 + pd, y0 + pd, r.width - 2 * pd, r.height - 2 * pd, f, true) }
      else if (DR[t.id]) {
        const im = new Image(); im.src = DR[t.id].getDataURL({ pixelRatio: S, backgroundColor: 'rgba(0,0,0,0)' }); await im.decode()
        g.beginPath(); g.roundRect(x0, y0, r.width, r.height, sy.rad); g.clip(); g.drawImage(im, x0 + pd, y0 + pd, r.width - 2 * pd, r.height - 2 * pd)
      }
      g.restore()
    }
    save(cv.toDataURL('image/png'), 'dashboard.png')
  }
  const openMain = f => { if (!f) return; nameRef.current = f.name.replace(/\.[^.]+$/, ''); f.text().then(parse) }
  const readTable = text => {
    const t = text.trim()
    try {
      if (/^[\[{]/.test(t)) { const j = JSON.parse(t), arr = Array.isArray(j) ? j : j.data, h = [...new Set(arr.flatMap(o => Object.keys(o)))]; return { h, rows: arr.map(o => Object.fromEntries(h.map(k => [k, o[k] == null ? '' : String(o[k])]))) } }
      const r = Papa.parse(t, { header: true, skipEmptyLines: true })
      if (r.meta.fields && r.meta.fields.length >= 2 && r.data.length) return { h: r.meta.fields, rows: r.data }
    } catch { /* abaikan */ }
    return null
  }
  const uname = (a, name) => { let n = name, i = 2; while (a.some(t => t.name === n)) n = name + ' ' + i++; return n }
  const addFiles = async fs => {
    const items = []
    for (const f of fs) { const r = readTable(await f.text()); if (!r) { alert(`File ${f.name} tidak terbaca.`); continue } items.push({ ...r, name: f.name.replace(/\.[^.]+$/, '') }) }
    items.forEach((it, i) => { if (!tabs.length && i === 0) { nameRef.current = it.name; load(it.h, it.rows) } else setTabs(a => [...a, { id: nid(), name: uname(a, it.name), ...mk(it.h, it.rows) }]) })
  }
  const delTable = id => {
    if (tabs.length === 1) return clear()
    const left = tabs.filter(t => t.id !== id); setTabs(left); setRels(a => a.filter(r => r.from !== id && r.to !== id)); if (main === id) setMain(left[0].id)
  }
  const ra = tabs.some(t => t.id === rb.a) ? rb.a : main, ta = tabs.find(t => t.id === ra) || { h: [], rows: [] }
  const rbb = tabs.some(t => t.id === rb.b) && rb.b !== ra ? rb.b : (tabs.find(t => t.id !== ra) || {}).id, tb = tabs.find(t => t.id === rbb) || { h: [], rows: [] }
  const rac = ta.h.includes(rb.ac) ? rb.ac : ta.h[0], rbc = tb.h.includes(rb.bc) ? rb.bc : tb.h[0]
  const addRel = () => {
    const uq = (t, c) => new Set(t.rows.map(r => r[c])).size === t.rows.length
    let r = { from: ra, fromCol: rac, to: rbb, toCol: rbc }
    if (!uq(tb, rbc) && uq(ta, rac)) r = { from: rbb, fromCol: rbc, to: ra, toCol: rac }
    if (rels.some(q => q.from === r.from && q.to === r.to && q.fromCol === r.fromCol && q.toCol === r.toCol)) return
    setRels(a => [...a, r])
  }
  const fb = Math.max(0, ...tiles.filter(t => t.fl).map(t => (t.y || 0) + t.h))
  const toggleFloat = t => {
    const D = document.getElementById('dash').getBoundingClientRect(), r = document.getElementById('tile-' + t.id).getBoundingClientRect(), cwid = document.querySelector('.dgrid').clientWidth / 12
    setTiles(a => a.map(o => (o.id !== t.id ? o : o.fl ? { ...o, fl: false, span: Math.max(2, Math.min(12, Math.round(o.w / cwid))) } : { ...o, fl: true, x: Math.round(r.left - D.left), y: Math.round(r.top - D.top), w: Math.round(r.width), z: Math.max(0, ...a.map(q => q.z || 0)) + 1 })))
  }
  const startMove = (e, t) => {
    e.preventDefault(); e.stopPropagation(); setDsel(t.id)
    const sx = e.clientX, sy = e.clientY, x0 = t.x, y0 = t.y
    const mv = ev => setTiles(a => a.map(o => (o.id === t.id ? { ...o, x: Math.max(0, Math.round(x0 + ev.clientX - sx)), y: Math.max(0, Math.round(y0 + ev.clientY - sy)) } : o)))
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  const zTile = (id, dir) => setTiles(a => { const zs = a.map(q => q.z || 0); return a.map(o => (o.id === id ? { ...o, z: dir > 0 ? Math.max(...zs) + 1 : Math.min(...zs) - 1 } : o)) })
  const tileStyle = t => { const q = { ...TS, ...t.s }; return { background: q.bg, border: q.bw > 0 && q.bs !== 'none' ? `${q.bw}px ${q.bs} ${q.bc}` : 'none', borderRadius: q.rad, boxShadow: q.sh ? `${q.sx}px ${q.sy}px ${q.sb}px ${hexA(q.sc, q.sa)}` : 'none', padding: q.pad, opacity: q.op / 100 } }
  const renderTile = t => (
    <div key={t.id} id={'tile-' + t.id} className={'tile' + (t.id === dsel ? ' sel' : '')} style={{ ...tileStyle(t), ...(t.fl ? { position: 'absolute', left: t.x, top: t.y, width: t.w, height: t.h, zIndex: 100 + (t.z || 0) } : { gridColumn: 'span ' + t.span, height: t.h }) }} onClick={() => setDsel(t.id)} onDragOver={e => e.preventDefault()} onDrop={e => { e.stopPropagation(); const id = e.dataTransfer.getData('tile'); if (id && !t.fl) moveTile(id, t.id) }}>
      {t.fl && <div className="fgrip" onMouseDown={e => startMove(e, t)} title="Tarik untuk memindah" />}
      <div className="tt">{!t.fl && <span draggable onDragStart={e => e.dataTransfer.setData('tile', t.id)} title="Tarik untuk memindah">⠿</span>}<span onClick={() => editTile(t)} title="Edit sheet">✎</span><span onClick={() => delTile(t.id)} title="Hapus">×</span></div>
      {(() => { const sh = sheets.find(q => q.id === t.sheet); if (!sh) return <div className="hint" style={{ padding: 12 }}>Sheet dihapus</div>; return sh.kind === 'chart' ? <ChartTile tid={t.id} cfg={sh.cfg} d={d} /> : <KpiTile k={sh.k} d={d} font={st.font} /> })()}
      <div className="rw" onMouseDown={e => startResize(e, t, 'w')} /><div className="rb" onMouseDown={e => startResize(e, t, 'h')} /><div className="rc" onMouseDown={e => startResize(e, t, 'wh')} />
    </div>
  )
  const applyTheme = k => { const t = THEMES[k]; setSt(o => ({ ...o, ...t, xLc: t.textColor, yLc: t.textColor, xNc: t.textColor, yNc: t.textColor })) }
  const uniq = c => [...new Set(d.rows.map(r => r[c]))].filter(v => v !== '' && v != null)
  const addF = c => { const t = d.t[c]; setCf(a => [...a, t === 'angka' ? { col: c, t: 'num', min: '', max: '' } : t === 'tanggal' ? { col: c, t: 'tgl', min: '', max: '' } : { col: c, t: 'kat', vals: uniq(c) }]) }
  const updF = (i, q) => setCf(a => a.map((f, j) => (j === i ? { ...f, ...q } : f)))
  const addCalc = () => {
    const nm = cn.trim()
    if (!nm || d.h.includes(nm)) return setCerr('Nama kolom kosong atau sudah dipakai.')
    if (!evalExpr(ce, d.h)) return setCerr('Rumus tidak valid. Pakai [NamaKolom], angka, + - * / dan kurung.')
    setCerr(''); setCalc(a => [...a, { name: nm, expr: ce }]); setYsel(o => new Set([...o, nm])); setCn(''); setCe('')
  }
  const loadUrl = async () => {
    try {
      const m = url.match(/spreadsheets\/d\/([^/]+)/), g = (url.match(/gid=(\d+)/) || [])[1]
      const u = url.includes('output=csv') || !m ? url : `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${g ? '&gid=' + g : ''}`
      const r = await fetch(u); if (!r.ok) throw 0
      parse(await r.text()); closePop('source')
    } catch { alert('Link tidak bisa dimuat. Pastikan sheet dipublikasikan ke web (Berkas → Bagikan → Publikasikan ke web → CSV).') }
  }
  const ins = (() => {
    const i = built && built.info; if (!i || !i.keys.length || !d) return ''
    const v = i.vals, f = q => fmtNum(q, st.nf, st.dec); let hi = 0, lo = 0
    v.forEach((q, j) => { if (q > v[hi]) hi = j; if (q < v[lo]) lo = j })
    let r = `Tertinggi: ${i.keys[hi]} (${f(v[hi])}) · Terendah: ${i.keys[lo]} (${f(v[lo])}) · Rata-rata: ${f(v.reduce((a, b) => a + b, 0) / v.length)}`
    const L = v.length
    if (st.sort === 'asli' && d.t[x] === 'tanggal' && L > 1 && v[L - 2]) r += ` · ${i.keys[L - 1]} ${v[L - 1] >= v[L - 2] ? 'naik' : 'turun'} ${fmtNum(Math.abs((v[L - 1] - v[L - 2]) / v[L - 2] * 100), 'id', 1)}% dari ${i.keys[L - 2]}`
    return r
  })()
  const setLabel = (i, k, v) => set('labels', st.labels.map((l, j) => (j === i ? { ...l, [k]: v } : l)))
  const cols = d ? [x, ...ys] : []
  const pages = fd ? Math.max(1, Math.ceil(fd.rows.length / PS)) : 1, pg = Math.min(page, pages - 1)
  const p0 = Math.max(0, Math.min(pg - 3, pages - 7)), pageList = Array.from({ length: Math.min(7, pages) }, (_, i) => p0 + i)

  return (
    <div className="app" style={{ "--sw": sw + "px" }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const fs = [...e.dataTransfer.files]; if (fs.length > 1) addFiles(fs); else openMain(fs[0]) }}>
      <aside>
        <h1>Chart Builder</h1>
        <div className="row" style={{ marginBottom: 12 }}><button className={mode === 'chart' ? 'on' : ''} onClick={() => setMode('chart')}>Chart</button><button className={mode === 'kpi' ? 'on' : ''} onClick={() => setMode('kpi')}>KPI</button><button className={mode === 'dash' ? 'on' : ''} onClick={() => setMode('dash')}>Dashboard{tiles.length ? ` (${tiles.length})` : ''}</button></div>
        <div className="drop" onClick={() => document.getElementById('f').click()}>Tarik file CSV / JSON ke mana saja di halaman ini, atau klik</div>
        <input id="f" type="file" accept=".csv,.tsv,.txt,.json" hidden onChange={e => { openMain(e.target.files[0]); e.target.value = '' }} />
        <input id="ft" type="file" accept=".csv,.tsv,.txt,.json" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
        <div className="row">{d ? <button onClick={clear}>Clear</button> : <button onClick={() => parse(SAMPLE)}>Data contoh</button>}<button disabled={!d || !ys.length} onClick={swap}>Tukar baris ↔ kolom</button></div>
        <div className="row"><button className={pops.includes('source') ? 'on' : ''} onClick={() => togPop('source')}>Tempel / link data</button><button className={pops.includes('rel') ? 'on' : ''} onClick={() => togPop('rel')}>Tabel & relasi{tabs.length > 1 ? ` (${tabs.length})` : ''}</button></div>
        {d && mode === 'chart' && <>
          <h2>2. Kolom</h2>
          <div className="zones">
            <div className="zone" onDragOver={e => e.preventDefault()} onDrop={dropX}><b>Sumbu X</b><span className="chip">{x}</span></div>
            <div className="zone" onDragOver={e => e.preventDefault()} onDrop={dropY}><b>Nilai Y</b>{ys.length ? <>{ys.slice(0, 6).map(h => <span className="chip" key={h}>{h}<i onClick={() => setY(h, false)}>×</i></span>)}{ys.length > 6 && <span className="chip">+{ys.length - 6}</span>}</> : <em>kosong</em>}</div>
          </div>
          {d.h.some(h => d.t[h] === 'tanggal') && <F l="Kelompok tanggal"><select value={gmode} disabled={d.t[x] !== 'tanggal'} onChange={e => setGmode(e.target.value)}><option value="asli">Per tanggal</option><option value="ym">Per bulan + tahun</option><option value="y">Per tahun</option><option value="m">Per bulan (semua tahun)</option><option value="dm">Per tanggal + bulan</option></select></F>}
          <div className="row"><button onClick={() => setYsel(new Set(numCols(d, x)))}>Pilih semua</button><button onClick={() => setYsel(new Set())}>Kosongkan</button></div>
          <F l="Pecah per kolom"><select value={cby} onChange={e => setCby(e.target.value)}><option value="">Tidak dipecah</option>{d.h.filter(h => h !== x && d.t[h] === 'kategori').map(h => <option key={h}>{h}</option>)}</select></F>
          <div className="row"><button className={pops.includes('cols') ? 'on' : ''} onClick={() => togPop('cols')}>Kelola kolom</button><button className={flt.length ? 'on' : ''} onClick={() => togPop('filter')}>Filter{flt.length ? ` (${flt.length})` : ''}</button></div>
          <div className="cols">
            {d.h.map(h => (
              <div className="crow" key={h} draggable onDragStart={e => drag(e, h)}>
                <input type="radio" name="x" title="Jadikan sumbu X" checked={x === h} onChange={() => setX(h)} />
                <input type="checkbox" title="Pakai sebagai nilai Y" disabled={d.t[h] !== 'angka' || h === x} checked={ysel.has(h) && h !== x} onChange={e => setY(h, e.target.checked)} />
                <span>{h}</span><small>{d.t[h]}</small>
              </div>
            ))}
          </div>
          <h2>3. Nilai & urutan</h2>
          <F l="Agregasi"><select value={st.agg} onChange={e => set('agg', e.target.value)}>{Object.entries(AGG).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F>
          <div className="row"><F l="Format angka"><select value={st.nf} onChange={e => set('nf', e.target.value)}>{Object.entries(NFS).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F><F l="Desimal"><Num v={st.dec} max={4} on={v => set('dec', v)} /></F></div>
          <div className="row"><F l="Urutkan"><select value={st.sort} onChange={e => set('sort', e.target.value)}><option value="asli">Urutan asli</option><option value="desc">Terbesar → terkecil</option><option value="asc">Terkecil → terbesar</option><option value="az">A → Z</option></select></F><F l="Top N (0 = semua)"><Num v={st.topn} max={500} on={v => set('topn', v)} /></F></div>
          {st.topn > 0 && <label className="f"><input type="checkbox" checked={st.others} onChange={e => set('others', e.target.checked)} /> Gabung sisanya jadi "Lainnya"</label>}
          <h2>4. Jenis chart</h2>
          <div className="chips">{Object.entries(TYPES).map(([k, n]) => <button key={k} className={k === type ? 'on' : ''} onClick={() => setType(k)}>{rec.list.includes(k) ? '★ ' : ''}{n}</button>)}</div>
          <h2>5. Tampilan</h2>
          <F l="Tema"><select value="" onChange={e => e.target.value && applyTheme(e.target.value)}><option value="">Pilih tema…</option>{Object.entries(THEME_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></F>
          <div className="row">{[['title', 'Judul'], ['legend', 'Legend'], ['axis', 'Sumbu']].map(([k, l]) => <button key={k} className={pops.includes(k) ? 'on' : ''} onClick={() => togPop(k)}>{l}</button>)}</div>
          <div className="row">{[['color', 'Warna'], ['ref', 'Label data & garis']].map(([k, l]) => <button key={k} className={pops.includes(k) ? 'on' : ''} onClick={() => togPop(k)}>{l}</button>)}</div>
          <div className="row"><button className={adding ? 'on' : ''} onClick={() => setAdding(a => !a)}>{adding ? 'Klik posisi di chart…' : '+ Label teks'}</button></div>
          <F l="Font"><select value={st.font} onChange={e => set('font', e.target.value)}>{FONTS.map(f => <option key={f}>{f}</option>)}</select></F>
          <div className="row"><F l="Ukuran teks (px)"><Num v={st.textSize} min={8} max={40} on={v => set('textSize', v)} /></F><F l="Tebal garis (px)"><Num v={st.lineWidth} min={1} max={12} on={v => set('lineWidth', v)} /></F></div>
          <h2>Margin chart (px)</h2>
          <div className="row">{[['t', 'Atas'], ['r', 'Kanan'], ['b', 'Bawah'], ['l', 'Kiri']].map(([k, l]) => <F key={k} l={l}><Num v={st.m[k]} max={300} on={v => setM(k, v)} /></F>)}</div>
          <label className="f"><input type="checkbox" checked={st.grid} onChange={e => set('grid', e.target.checked)} /> Tampilkan garis grid</label>
        </>}
        {d && mode === 'kpi' && (() => {
          const q = ksh
          if (!q) return <><h2>Kartu KPI</h2><div className="row"><button onClick={addKpi}>+ KPI</button></div></>
          const k = nk(q.k), up = u => upKpi(q.id, u), c = kpiCalc(k, d), dcols = d.h.filter(h => d.t[h] === 'tanggal')
          return <>
            <h2>Kartu KPI</h2>
            <div className="row"><button onClick={addKpi}>+ KPI</button><button onClick={() => dupSheet(q.id)}>Duplikat</button><button disabled={ksheets.length < 2} onClick={() => delSheet(q.id)}>Hapus</button></div>
            <div className="row"><button onClick={() => addTile(q.id)}>+ Ke dashboard</button><button onClick={tidyKpi}>Rapikan</button></div>
            <F l="Judul kartu"><input type="text" value={k.title} onChange={e => up({ title: e.target.value })} /></F>
            <h2>Data</h2>
            <F l="Kolom"><select value={k.col} onChange={e => up({ col: e.target.value })}>{d.h.filter(h => k.agg === 'count' || d.t[h] === 'angka').map(h => <option key={h}>{h}</option>)}</select></F>
            <F l="Agregasi"><select value={k.agg} onChange={e => up({ agg: e.target.value })}>{Object.entries(AGG).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F>
            <div className="row"><button className={pops.includes('filter') ? 'on' : ''} onClick={() => togPop('filter')}>Filter{(k.flt || []).length ? ` (${k.flt.length})` : ''}</button></div>
            {dcols.length > 0 && <>
              <h2>Periode & perbandingan</h2>
              <div className="row"><F l="Kolom tanggal"><select value={k.dcol || dcols[0]} onChange={e => up({ dcol: e.target.value })}>{dcols.map(h => <option key={h}>{h}</option>)}</select></F><F l="Periode"><select value={k.per} onChange={e => up({ per: e.target.value })}><option value="asli">Harian</option><option value="ym">Bulanan</option><option value="y">Tahunan</option></select></F></div>
              <F l="Nilai utama"><select value={k.basis} onChange={e => up({ basis: e.target.value })}><option value="all">Total semua data</option><option value="last">Periode terakhir</option><option value="pick">Pilih periode…</option></select></F>
              {k.basis === 'pick' && c && <F l="Periode dipilih"><select value={k.pick || (c.series.length ? c.series[c.series.length - 1].l : '')} onChange={e => up({ pick: e.target.value })}>{[...c.series].reverse().map(p => <option key={p.l}>{p.l}</option>)}</select></F>}
              <div className="row"><F l="Bandingkan dengan"><select value={k.cmp} onChange={e => up({ cmp: e.target.value })}><option value="none">Tanpa perbandingan</option><option value="prev">Periode sebelumnya</option><option value="yoy">Periode sama tahun lalu</option></select></F><F l="Tampilkan"><select value={k.dmode} onChange={e => up({ dmode: e.target.value })}><option value="pct">Persen</option><option value="abs">Selisih</option><option value="both">Keduanya</option></select></F></div>
            </>}
            {c && <div className="kinfo">{c.exp}</div>}
            <h2>Format angka</h2>
            <div className="row"><F l="Format"><select value={k.nf} onChange={e => up({ nf: e.target.value })}>{Object.entries(NFS).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F><F l="Desimal"><Num v={k.dec} max={4} on={v => up({ dec: v })} /></F></div>
            <h2>Desain</h2>
            <div className="row"><button className={pops.includes('kstyle') ? 'on' : ''} onClick={() => togPop('kstyle')}>Gaya elemen</button><button className={pops.includes('tstyle') ? 'on' : ''} onClick={() => togPop('tstyle')}>Gaya kartu</button></div>
          </>
        })()}
        {mode === 'dash' && (() => {
          const t = tiles.find(q => q.id === dsel), upT = u => setTiles(a => a.map(o => (o.id === dsel ? { ...o, ...u } : o)))
          const cur = dcv.w ? `${dcv.w}x${dcv.h}` : 'auto', known = ['auto', '1280x720', '1920x1080', '1080x1080'].includes(cur) ? cur : 'custom'
          const sdc = (k, v) => setDcv(o => ({ ...o, [k]: v }))
          return <>
            <h2>Dashboard</h2>
            <div className="row"><button className={pops.includes('dtitle') ? 'on' : ''} onClick={() => togPop('dtitle')}>Judul & subjudul</button><button disabled={!tiles.length} onClick={autoLayout}>Rapikan otomatis</button></div>
            <F l="Warna latar"><Color v={dbg} on={setDbg} /></F>
            <F l="Tambah sheet ke dashboard"><select value="" onChange={e => e.target.value && addTile(e.target.value)}><option value="">Pilih sheet…</option>{sheets.map(o => <option key={o.id} value={o.id}>{(o.kind === 'kpi' ? 'KPI · ' : 'Chart · ') + o.name}</option>)}</select></F>
            <h2>Kanvas</h2>
            <F l="Ukuran"><select value={known} onChange={e => { if (e.target.value === 'custom') return; const [w, h] = e.target.value === 'auto' ? [0, 0] : e.target.value.split('x').map(Number); setDcv(o => ({ ...o, w, h })) }}><option value="auto">Otomatis (penuh)</option><option value="1280x720">1280 × 720</option><option value="1920x1080">1920 × 1080</option><option value="1080x1080">1080 × 1080</option><option value="custom">Custom</option></select></F>
            <div className="row"><F l="Lebar (px, 0 = penuh)"><Num v={dcv.w} max={6000} on={v => sdc('w', v)} /></F><F l="Tinggi min (px)"><Num v={dcv.h} max={6000} on={v => sdc('h', v)} /></F></div>
            <div className="row"><F l="Jarak tile (px)"><Num v={dcv.gap} max={60} on={v => sdc('gap', v)} /></F><F l="Padding (px)"><Num v={dcv.pad} max={120} on={v => sdc('pad', v)} /></F></div>
            <div className="row"><button className="on" disabled={!tiles.length} onClick={exportDash}>Download PNG</button><button onClick={saveProject}>Simpan proyek</button></div>
            {t && <>
              <h2>Tile terpilih</h2>
              <div className="row"><button className={!t.fl ? 'on' : ''} onClick={() => t.fl && toggleFloat(t)}>Tiled</button><button className={t.fl ? 'on' : ''} onClick={() => !t.fl && toggleFloat(t)}>Mengambang</button></div>
              {t.fl ? <>
                <div className="row"><F l="X (px)"><Num v={t.x} max={9999} on={v => upT({ x: v })} /></F><F l="Y (px)"><Num v={t.y} max={9999} on={v => upT({ y: v })} /></F></div>
                <div className="row"><F l="Lebar (px)"><Num v={t.w} min={80} max={4000} on={v => upT({ w: v })} /></F><F l="Tinggi (px)"><Num v={t.h} min={60} max={4000} on={v => upT({ h: v })} /></F></div>
                <div className="row"><button onClick={() => zTile(t.id, 1)}>Ke depan</button><button onClick={() => zTile(t.id, -1)}>Ke belakang</button></div>
              </> : <>
                <div className="row"><F l="Lebar (kolom 2–12)"><Num v={t.span} min={2} max={12} on={v => upT({ span: v })} /></F><F l="Tinggi (px)"><Num v={t.h} min={120} max={1000} on={v => upT({ h: v })} /></F></div>
                <div className="row"><button onClick={() => moveBy(t.id, -1)}>↑ Naik</button><button onClick={() => moveBy(t.id, 1)}>↓ Turun</button></div>
              </>}
              <div className="row"><button className={pops.includes('tstyle') ? 'on' : ''} onClick={() => togPop('tstyle')}>Gaya tile</button><button onClick={() => editTile(t)}>Edit sheet</button></div>
              <div className="row"><button onClick={() => dupTile(t)}>Duplikat</button><button onClick={() => delTile(t.id)}>Hapus tile</button></div>
            </>}
          </>
        })()}
      </aside>
      <div className="rz" onMouseDown={startRz} />
      <div className="stage">
        {mode === 'chart' && d && <div className="stabs">
          {sheets.filter(o => o.kind === 'chart').map(o => <div key={o.id} className={'stab' + (o.id === asheet ? ' on' : '')} onClick={() => selectSheet(o.id)} onDoubleClick={() => renameSheet(o.id)} title="Klik dua kali untuk ganti nama"><span>{o.name}</span>{o.id === asheet && <><i title="Duplikat" onClick={e => { e.stopPropagation(); dupSheet(o.id) }}>⧉</i>{sheets.filter(q => q.kind === 'chart').length > 1 && <i title="Hapus" onClick={e => { e.stopPropagation(); delSheet(o.id) }}>×</i>}</>}</div>)}
          <button onClick={newSheet}>+ Sheet</button>
        </div>}
        <div className="box" ref={el} style={{ display: mode === 'chart' ? 'block' : 'none' }} />
        {mode === 'chart' && ins && <div className="insight">{ins}</div>}
        <div className="row bar" style={{ display: mode === 'chart' ? 'flex' : 'none' }}>
          <button disabled={H.current.i <= 0} onClick={undo} title="Undo (Ctrl+Z)">↶ Undo</button>
          <button disabled={H.current.i >= H.current.s.length - 1} onClick={redo} title="Redo (Ctrl+Y)">↷ Redo</button>
          <button className={pops.includes('export') ? 'on' : ''} disabled={!built} onClick={() => togPop('export')}>Export & simpan</button>
          {d && asheet && <button onClick={() => addTile(asheet)}>+ Ke dashboard</button>}
          {d && <button onClick={() => setShowTable(t => !t)}>{showTable ? 'Table On' : 'Table Off'}</button>}
          <span className="hint">{d ? '' : 'Upload CSV, tempel data, atau pakai data contoh untuk mulai.'}</span>
        </div>
        {mode === 'kpi' && <>
          <div className="kcanvas" style={{ minHeight: Math.max(300, ...ksheets.map(o => o.y + o.h + 24)) }}>
            {!d && <div className="hint" style={{ padding: 16 }}>Upload CSV atau pakai data contoh untuk mulai.</div>}
            {d && ksheets.map(o => (
              <div key={o.id} className={'tile kfloat' + (o.id === ksel ? ' sel' : '')} style={{ ...tileStyle(o), position: 'absolute', left: o.x, top: o.y, width: o.w, height: o.h }} onClick={() => setKsel(o.id)}>
                <div className="fgrip" onMouseDown={e => kMove(e, o)} title="Tarik untuk memindah" />
                <div className="tt"><span onClick={() => dupSheet(o.id)} title="Duplikat">⧉</span>{ksheets.length > 1 && <span onClick={() => delSheet(o.id)} title="Hapus">×</span>}</div>
                <KpiCard k={o.k} c={kpiCalc(o.k, d)} font={st.font} onClick={() => {}} />
                <div className="rw" onMouseDown={e => kResize(e, o, 'w')} /><div className="rb" onMouseDown={e => kResize(e, o, 'h')} /><div className="rc" onMouseDown={e => kResize(e, o, 'wh')} />
              </div>
            ))}
          </div>
          {d && <div className="row bar"><button className="on" onClick={exportKpi}>Download PNG</button><button onClick={() => setShowTable(t => !t)}>{showTable ? 'Table On' : 'Table Off'}</button></div>}
        </>}
        {mode === 'dash' && <div className="dscroll"><div id="dash" className="dash" style={{ background: dbg, width: dcv.w || '100%', minHeight: Math.max(dcv.h, fb ? fb + dcv.pad : 0) || undefined, padding: dcv.pad, gap: dcv.gap }}>
          <div className="dh" style={{ textAlign: dst.align, fontFamily: (dst.font || st.font) + ', sans-serif' }} onClick={() => setPop('dtitle')}>
            <div className="dtt" style={{ fontSize: dst.tsize, color: dst.tcolor }}><RichText text={dtitle} /></div>
            {dsub && <div className="dss" style={{ fontSize: dst.ssize, color: dst.scolor }}><RichText text={dsub} /></div>}
          </div>
          {!tiles.length && <div className="hint">Dashboard masih kosong. Buat chart di mode Chart lalu klik "+ Ke dashboard", atau tambahkan kartu dari mode KPI.</div>}
          <div className="dgrid" style={{ gap: dcv.gap }}>{tiles.filter(t => !t.fl).map(renderTile)}</div>
          {tiles.filter(t => t.fl).map(renderTile)}
        </div></div>}
        {d && showTable && mode !== 'dash' && <>
          <div className="tbl">
            <table><thead><tr><th>#</th>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{fd.rows.slice(pg * PS, (pg + 1) * PS).map((r, i) => <tr key={i}><td className="idx">{pg * PS + i + 1}</td>{cols.map(c => <td key={c}>{r[c]}</td>)}</tr>)}</tbody></table>
          </div>
          <div className="pager">
            <span className="hint">{Math.min(pg * PS + 1, fd.rows.length)}–{Math.min((pg + 1) * PS, fd.rows.length)} dari {fd.rows.length} baris{flt.length ? ` (difilter dari ${d.rows.length})` : ''}</span>
            <button disabled={pg === 0} onClick={() => setPage(0)}>«</button>
            <button disabled={pg === 0} onClick={() => setPage(pg - 1)}>‹</button>
            {pageList.map(q => <button key={q} className={q === pg ? 'on' : ''} onClick={() => setPage(q)}>{q + 1}</button>)}
            <button disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>›</button>
            <button disabled={pg >= pages - 1} onClick={() => setPage(pages - 1)}>»</button>
          </div>
        </>}
      </div>
      {ld && <div className="ov"><div className="pop"><h3>Memuat data…</h3><div className="hint">{ld.n.toLocaleString('id-ID')} baris</div><div className="lb"><div style={{ width: ld.p + '%' }} /></div><div className="hint">{Math.round(ld.p)}%</div></div></div>}
      {pops.map(n => (
        <Floating key={n} name={n} z={zm[n] || 20} title={NAMES[n]} onFocus={() => focusPop(n)} onClose={() => closePop(n)}>
          {n === 'title' && <>
            <F l="Judul"><RichInput v={st.title} on={v => set('title', v)} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={st.titleSize} min={8} max={80} on={v => set('titleSize', v)} /></F><F l="Rata"><select value={st.titleAlign} onChange={e => set('titleAlign', e.target.value)}><option value="left">Kiri</option><option value="center">Tengah</option><option value="right">Kanan</option></select></F></div>
            <F l="Warna judul"><Color v={st.titleColor} on={v => set('titleColor', v)} /></F>
            <F l="Subjudul"><RichInput v={st.subtitle} on={v => set('subtitle', v)} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={st.subSize} min={8} max={40} on={v => set('subSize', v)} /></F><F l="Warna"><Color v={st.subColor} on={v => set('subColor', v)} /></F></div>
          </>}
          {n === 'legend' && <>
            <label className="f"><input type="checkbox" checked={st.legend} onChange={e => set('legend', e.target.checked)} /> Tampilkan legend</label>
            <F l="Posisi"><select value={st.legendPos} onChange={e => set('legendPos', e.target.value)}><option value="top">Atas</option><option value="bottom">Bawah</option><option value="left">Kiri</option><option value="right">Kanan</option></select></F>
            <F l="Ukuran teks (px)"><Num v={st.legendSize} min={8} max={40} on={v => set('legendSize', v)} /></F>
            <F l="Warna teks legend"><Color v={st.legendColor} on={v => set('legendColor', v)} /></F>
          </>}
          {n === 'axis' && ['x', 'y'].map(a => (
            <div className="sec" key={a}>
              <b>Sumbu {a.toUpperCase()}</b>
              <F l="Nama sumbu"><input type="text" value={st[a + 'Name']} onChange={e => set(a + 'Name', e.target.value)} /></F>
              <div className="row"><F l="Ukuran nama (px)"><Num v={st[a + 'Ns']} min={6} max={40} on={v => set(a + 'Ns', v)} /></F><F l="Warna nama"><Color v={st[a + 'Nc']} on={v => set(a + 'Nc', v)} /></F></div>
              <label className="f"><input type="checkbox" checked={st[a + 'Nb']} onChange={e => set(a + 'Nb', e.target.checked)} /> Nama tebal</label>
              <div className="row"><F l="Ukuran label (px)"><Num v={st[a + 'Ls']} min={6} max={40} on={v => set(a + 'Ls', v)} /></F><F l="Lebar wrap (px, 0 = mati)"><Num v={st[a + 'Lw']} max={400} on={v => set(a + 'Lw', v)} /></F></div>
              <F l="Warna label"><Color v={st[a + 'Lc']} on={v => set(a + 'Lc', v)} /></F>
              <label className="f"><input type="checkbox" checked={st[a + 'Lb']} onChange={e => set(a + 'Lb', e.target.checked)} /> Label tebal</label>
            </div>
          ))}
          {n === 'color' && <>
            {[['bg', 'Latar chart'], ['textColor', 'Teks umum'], ['titleColor', 'Judul'], ['subColor', 'Subjudul'], ['legendColor', 'Teks legend'], ['axisColor', 'Garis sumbu'], ['gridColor', 'Garis grid']].map(([k, l]) => <F key={k} l={l}><Color v={st[k]} on={v => set(k, v)} /></F>)}
            <div className="sec"><b>{ROUND.includes(type) ? 'Warna potongan' : 'Warna seri (dan kotak legend)'}</b>
              {built && Array.from({ length: Math.min(built.n, 12) }, (_, i) => <F key={i} l={built.names[i]}><Color v={st.colors[i]} on={v => set('colors', st.colors.map((c, j) => (j === i ? v : c)))} /></F>)}
            </div>
          </>}
          {n === 'label' && (() => {
            if (!st.labels.length) return null
            const i = selL < 0 || selL >= st.labels.length ? st.labels.length - 1 : selL, l = st.labels[i]
            return <>
              <F l="Teks"><RichInput v={l.text} rows={2} on={v => setLabel(i, 'text', v)} /></F>
              <div className="row"><F l="Ukuran (px)"><Num v={l.size} min={8} max={80} on={v => setLabel(i, 'size', v)} /></F><F l="Warna"><Color v={l.color} on={v => setLabel(i, 'color', v)} /></F></div>
              <button onClick={() => { set('labels', st.labels.filter((_, j) => j !== i)); closePop('label') }}>Hapus label</button>
            </>
          })()}
          {n === 'filter' && d && <>
            <div className="row"><select value="" onChange={e => e.target.value && addF(e.target.value)}><option value="">+ Tambah filter pada kolom…</option>{d.h.filter(h => !cf.some(f => f.col === h)).map(h => <option key={h}>{h}</option>)}</select><button disabled={!cf.length} onClick={() => setCf([])}>Reset semua</button></div>
            {cf.map((f, i) => <div className="sec" key={f.col}>
              <div className="row"><b>{f.col}</b><button onClick={() => setCf(a => a.filter((_, j) => j !== i))}>Hapus</button></div>
              {f.t === 'kat' && <>
                <div className="row"><button onClick={() => updF(i, { vals: uniq(f.col) })}>Pilih semua</button><button onClick={() => updF(i, { vals: [] })}>Kosongkan</button></div>
                <div className="fl">{uniq(f.col).slice(0, 200).map(v => <label key={v} className="chk"><input type="checkbox" checked={f.vals.includes(v)} onChange={e => updF(i, { vals: e.target.checked ? [...f.vals, v] : f.vals.filter(q => q !== v) })} />{v}</label>)}</div>
              </>}
              {f.t === 'num' && <div className="row"><F l="Min"><input type="number" value={f.min} onChange={e => updF(i, { min: e.target.value })} /></F><F l="Maks"><input type="number" value={f.max} onChange={e => updF(i, { max: e.target.value })} /></F></div>}
              {f.t === 'tgl' && <div className="row"><F l="Dari"><input type="date" value={f.min} onChange={e => updF(i, { min: e.target.value })} /></F><F l="Sampai"><input type="date" value={f.max} onChange={e => updF(i, { max: e.target.value })} /></F></div>}
            </div>)}
            <div className="stat">{mkFd(d, cf).rows.length} dari {d.rows.length} baris dipakai</div>
          </>}
          {n === 'cols' && d && <>
            {d.h.map(h => <div className="row" key={h}><span style={{ flex: 2 }}>{h}</span><select value={d.t[h]} onChange={e => setTov(o => ({ ...o, [h]: e.target.value }))}><option value="angka">angka</option><option value="tanggal">tanggal</option><option value="kategori">kategori</option></select></div>)}
            <div className="sec"><b>Kolom hitung</b>
              <F l="Nama kolom"><input type="text" value={cn} onChange={e => setCn(e.target.value)} /></F>
              <F l="Rumus"><input type="text" placeholder="[Harga_Satuan] * [Jumlah]" value={ce} onChange={e => setCe(e.target.value)} /></F>
              {cerr && <div className="err">{cerr}</div>}
              <button className="on" onClick={addCalc}>Tambah kolom</button>
              {calc.map((c, i) => <div className="row" key={i}><span style={{ flex: 3 }}>{c.name} = {c.expr}</span><button onClick={() => setCalc(a => a.filter((_, j) => j !== i))}>×</button></div>)}
            </div>
          </>}
          {n === 'ref' && <>
            <label className="f"><input type="checkbox" checked={st.dl} onChange={e => set('dl', e.target.checked)} /> Tampilkan label data</label>
            <F l="Garis referensi"><select value={st.ref} onChange={e => set('ref', e.target.value)}><option value="none">Tidak ada</option><option value="average">Rata-rata</option><option value="max">Maksimum</option><option value="min">Minimum</option><option value="target">Target (isi nilai)</option></select></F>
            {st.ref === 'target' && <F l="Nilai target"><Num v={st.refVal} max={1e12} on={v => set('refVal', v)} /></F>}
            <F l="Warna garis"><Color v={st.refColor} on={v => set('refColor', v)} /></F>
          </>}
          {n === 'source' && <>
            <F l="Tempel data (dari Excel / Google Sheets)"><textarea rows={5} value={paste} onChange={e => setPaste(e.target.value)} /></F>
            <button className="on" disabled={!paste.trim()} onClick={() => { parse(paste); setPaste(''); closePop('source') }}>Muat data tempel</button>
            <div className="sec"><F l="Link Google Sheets"><input type="text" value={url} onChange={e => setUrl(e.target.value)} /></F><button disabled={!url.trim()} onClick={loadUrl}>Muat dari link</button></div>
          </>}
          {n === 'export' && <>
            <F l="Format"><select value={fmt} onChange={e => setFmt(e.target.value)}><option value="png">PNG</option><option value="jpg">JPG</option><option value="svg">SVG (vektor)</option><option value="csv">CSV (data dipakai)</option></select></F>
            {fmt !== 'csv' && <F l="Ukuran gambar"><select value={esz} onChange={e => setEsz(e.target.value)}><option value="auto">Sesuai layar</option><option value="1080x1080">1080 × 1080 (Instagram)</option><option value="1080x1350">1080 × 1350 (Potret)</option><option value="1920x1080">1920 × 1080 (Slide 16:9)</option><option value="1200x630">1200 × 630 (Link/sosmed)</option><option value="custom">Custom…</option></select></F>}
            {fmt !== 'csv' && esz === 'custom' && <div className="row"><F l="Lebar (px)"><Num v={cw} min={200} max={6000} on={setCw} /></F><F l="Tinggi (px)"><Num v={ch} min={200} max={6000} on={setCh} /></F></div>}
            {(fmt === 'png' || fmt === 'jpg') && esz === 'auto' && <F l="Resolusi"><select value={scale} onChange={e => setScale(+e.target.value)}><option value={1}>1x</option><option value={2}>2x</option><option value={4}>4x</option></select></F>}
            <button className="on" disabled={!built} onClick={exportAs}>Download</button>
            <div className="sec"><b>Proyek (data + pengaturan + dashboard)</b><div className="row"><button onClick={saveProject}>Simpan proyek</button><button onClick={() => document.getElementById('f').click()}>Buka file…</button></div></div>
          </>}
          {n === 'kstyle' && ksh && <KpiStyle k={ksh.k} up={u => upKpi(ksh.id, u)} />}
          {n === 'dtitle' && <>
            <F l="Judul"><RichInput v={dtitle} rows={2} on={setDt} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={dst.tsize} min={12} max={80} on={v => sd('tsize', v)} /></F><F l="Warna"><Color v={dst.tcolor} on={v => sd('tcolor', v)} /></F></div>
            <F l="Subjudul"><RichInput v={dsub} rows={2} on={setDs} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={dst.ssize} min={8} max={40} on={v => sd('ssize', v)} /></F><F l="Warna"><Color v={dst.scolor} on={v => sd('scolor', v)} /></F></div>
            <div className="row"><F l="Rata"><select value={dst.align} onChange={e => sd('align', e.target.value)}><option value="left">Kiri</option><option value="center">Tengah</option><option value="right">Kanan</option></select></F><F l="Font"><select value={dst.font} onChange={e => sd('font', e.target.value)}><option value="">Ikut chart</option>{FONTS.map(f => <option key={f}>{f}</option>)}</select></F></div>
          </>}
          {n === 'rel' && (() => {
            const nm = id => (tabs.find(t => t.id === id) || {}).name
            const used = new Set([main]); let ch = true
            while (ch) { ch = false; rels.forEach(r => { if (used.has(r.from) && !used.has(r.to)) { used.add(r.to); ch = true } }) }
            const sug = tabs.length > 1 ? suggestRels(tabs, rels) : []
            return <>
              <div className="hint">Pilih tabel utama (dasar chart). Pilih relasi bila punya lebih dari satu tabel.</div>
              {tabs.map(t => <div className="trow" key={t.id}><label><input type="radio" name="mt" checked={main === t.id} onChange={() => setMain(t.id)} /> <b>{t.name}</b></label><span className="hint">{t.rows.length} baris · {t.h.length} kolom</span><button onClick={() => delTable(t.id)}>×</button></div>)}
              <button onClick={() => document.getElementById('ft').click()}>+ Tambah tabel</button>
              {tabs.length > 1 && <div className="sec">
                <b>Hubungkan dua tabel lewat kolom kunci</b>
                <div className="row"><F l="Tabel A"><select value={ra} onChange={e => setRb({ ...rb, a: e.target.value, ac: '' })}>{tabs.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></F><F l="Kolom kunci A"><select value={rac} onChange={e => setRb({ ...rb, ac: e.target.value })}>{ta.h.map(c => <option key={c}>{c}</option>)}</select></F></div>
                <div className="row"><F l="Tabel B"><select value={rbb} onChange={e => setRb({ ...rb, b: e.target.value, bc: '' })}>{tabs.filter(t => t.id !== ra).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></F><F l="Kolom kunci B"><select value={rbc} onChange={e => setRb({ ...rb, bc: e.target.value })}>{tb.h.map(c => <option key={c}>{c}</option>)}</select></F></div>
                <button className="on" onClick={addRel}>Hubungkan</button>
                {sug.length > 0 && <div className="sugs">{sug.map((r, i) => <button key={i} onClick={() => setRels(a => [...a, { from: r.from, fromCol: r.fromCol, to: r.to, toCol: r.toCol }])}>Saran: {nm(r.from)}.{r.fromCol} → {nm(r.to)}.{r.toCol} ({r.pct}% cocok)</button>)}</div>}
              </div>}
              {rels.length > 0 && <div className="sec"><b>Relasi aktif</b>
                {rels.map((r, i) => <div className="relrow" key={i}><span className="rtab">{nm(r.from)}.{r.fromCol}</span><span className="rarr">N ➜ 1</span><span className="rtab">{nm(r.to)}.{r.toCol}</span><small>{relStats(tabs, r)}% cocok{used.has(r.from) && used.has(r.to) ? '' : ' · tidak dipakai'}</small><button onClick={() => setRels(a => a.filter((_, j) => j !== i))}>×</button></div>)}
              </div>}
            </>
          })()}
          {n === 'tstyle' && (() => {
            const kt = mode === 'kpi' && ksh, t = kt ? ksh : tiles.find(q => q.id === dsel)
            if (!t) return <div className="hint">Pilih tile atau kartu dulu.</div>
            const q = { ...TS, ...t.s }, us = v => (kt ? upSheet(ksh.id, { s: { ...TS, ...ksh.s, ...v } }) : setTiles(a => a.map(o => (o.id === dsel ? { ...o, s: { ...TS, ...o.s, ...v } } : o))))
            return <>
              <div className="chips">{Object.entries(TSP).map(([k, v]) => <button key={k} onClick={() => us(v.s)}>{v.n}</button>)}</div>
              <F l="Warna latar"><Color v={q.bg} on={v => us({ bg: v })} /></F>
              <div className="sec"><b>Garis tepi</b>
                <div className="row"><F l="Tebal (px)"><Num v={q.bw} max={12} on={v => us({ bw: v })} /></F><F l="Gaya"><select value={q.bs} onChange={e => us({ bs: e.target.value })}><option value="solid">Solid</option><option value="dashed">Putus-putus</option><option value="dotted">Titik</option><option value="none">Tanpa</option></select></F></div>
                <div className="row"><F l="Warna"><Color v={q.bc} on={v => us({ bc: v })} /></F><F l="Sudut (px)"><Num v={q.rad} max={80} on={v => us({ rad: v })} /></F></div>
              </div>
              <div className="sec"><label className="f"><input type="checkbox" checked={q.sh} onChange={e => us({ sh: e.target.checked })} /> Bayangan</label>
                {q.sh && <>
                  <div className="row"><F l="X (px)"><Num v={q.sx} min={-60} max={60} on={v => us({ sx: v })} /></F><F l="Y (px)"><Num v={q.sy} min={-60} max={60} on={v => us({ sy: v })} /></F><F l="Blur"><Num v={q.sb} max={100} on={v => us({ sb: v })} /></F></div>
                  <div className="row"><F l="Warna"><Color v={q.sc} on={v => us({ sc: v })} /></F><F l="Transparansi (%)"><Num v={q.sa} max={100} on={v => us({ sa: v })} /></F></div>
                </>}
              </div>
              <div className="row"><F l="Jarak dalam (px)"><Num v={q.pad} max={60} on={v => us({ pad: v })} /></F><F l="Opasitas (%)"><Num v={q.op} min={10} max={100} on={v => us({ op: v })} /></F></div>
              <div className="row"><button onClick={() => { const { bg, ...rest } = q; (kt ? setSheets(a => a.map(o => (o.kind === 'kpi' ? { ...o, s: { ...TS, ...o.s, ...rest } } : o))) : setTiles(a => a.map(o => ({ ...o, s: { ...TS, ...o.s, ...rest } })))) }}>Terapkan ke semua tile</button><button onClick={() => us({ ...TS, bg: q.bg })}>Reset</button></div>
            </>
          })()}
        </Floating>
      ))}
    </div>
  )
}