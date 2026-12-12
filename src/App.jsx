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
  if (v.filter(x => /[-\/]/.test(x) && !isNaN(Date.parse(x))).length / v.length >= .9) return 'tanggal'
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
const mkKpi = nd => ({ title: 'Total ' + (nd.h.find(h => nd.t[h] === 'angka') || nd.h[0]), col: nd.h.find(h => nd.t[h] === 'angka') || nd.h[0], agg: 'sum', basis: 'all', per: 'ym', nf: 'id', dec: 0, size: 40, color: '#111111', bg: '#ffffff', target: 0, cmp: true, spark: true })
function kpiCalc(k, d) {
  if (!d || !k) return null
  const A = rows => k.agg === 'count' ? rows.filter(r => r[k.col] !== '' && r[k.col] != null).length : aggf(rows.map(r => num(r[k.col])).filter(v => !isNaN(v)), k.agg)
  const dc = d.h.find(h => d.t[h] === 'tanggal')
  let series = []
  if (dc) {
    const g = new Map()
    d.rows.forEach(r => { const [l, o] = grp(r[dc], k.per); if (!g.has(l)) g.set(l, { o, rows: [] }); g.get(l).rows.push(r) })
    series = [...g.entries()].sort((a, b) => a[1].o - b[1].o).map(([l, e]) => ({ l, v: A(e.rows) }))
  }
  const last = series.length ? series[series.length - 1].v : null, prev = series.length > 1 ? series[series.length - 2].v : null
  return { value: k.basis === 'last' && last != null ? last : A(d.rows), series, delta: last != null && prev ? (last - prev) / Math.abs(prev) * 100 : null }
}
const Spark = ({ s, color }) => {
  const mn = Math.min(...s), r = Math.max(...s) - mn || 1
  const pts = s.map((v, i) => `${i / (s.length - 1) * 100},${27 - (v - mn) / r * 25}`).join(' ')
  return <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="spark"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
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
  const K = { ...KDEF, ...k }
  return <>
    <F l="Keterangan di bawah angka"><input type="text" value={K.sub} onChange={e => up({ sub: e.target.value })} /></F>
    <div className="row"><F l="Awalan (mis. Rp)"><input type="text" value={K.pre} onChange={e => up({ pre: e.target.value })} /></F><F l="Akhiran (mis. unit)"><input type="text" value={K.suf} onChange={e => up({ suf: e.target.value })} /></F></div>
    <div className="row"><F l="Rata"><select value={K.align} onChange={e => up({ align: e.target.value })}><option value="left">Kiri</option><option value="center">Tengah</option><option value="right">Kanan</option></select></F><F l="Tebal angka"><select value={K.weight} onChange={e => up({ weight: +e.target.value })}>{[400, 500, 600, 700, 800].map(w => <option key={w} value={w}>{w}</option>)}</select></F></div>
    <div className="row"><F l="Ukuran judul (px)"><Num v={K.tsize} min={9} max={30} on={v => up({ tsize: v })} /></F><F l="Warna judul"><Color v={K.tcolor} on={v => up({ tcolor: v })} /></F></div>
    <div className="row"><F l="Sudut (px)"><Num v={K.radius} max={40} on={v => up({ radius: v })} /></F><F l="Warna tepi"><Color v={K.border} on={v => up({ border: v })} /></F></div>
  </>
}
function tileBuild(d0, c, w, h) {
  const d = mkD(d0, c.calc || [], c.tov || {}), fd = mkFd(d, c.flt || [])
  if (!d.h.includes(c.x)) return null
  const ys = c.ys.filter(y => d.t[y] === 'angka' && y !== c.x)
  if (!ys.length) return null
  const view = mkView(fd, c.x, c.gmode), pv = mkPv(view, c.cby, c.x, ys, c.st.agg)
  const ref = c.ref || { w: 900, h: 520 }, st2 = scaleSt(c.st, Math.max(0.7, Math.min(1.3, Math.min(w / ref.w, h / ref.h))))
  return buildOption(pv ? pv.d : view, pv ? pv.ys : ys, c.x, c.type, pv ? { ...st2, agg: 'sum' } : st2, { w, h }, { mv() {}, open() {} })
}
const DR = {}
function ChartTile({ t, d0 }) {
  const el = useRef(), ch = useRef(), [sz, setSz] = useState({ w: 400, h: t.h })
  useEffect(() => {
    const c = echarts.init(el.current); ch.current = c; DR[t.id] = c
    const rs = () => { c.resize(); setSz({ w: c.getWidth(), h: c.getHeight() }) }; rs()
    const ro = new ResizeObserver(rs); ro.observe(el.current)
    return () => { ro.disconnect(); c.dispose(); delete DR[t.id] }
  }, [])
  useEffect(() => { const o = d0 && tileBuild(d0, t.cfg, sz.w, sz.h); o ? ch.current.setOption(o.o, true) : ch.current.clear() }, [d0, t.cfg, sz])
  return <div ref={el} style={{ width: '100%', height: '100%' }} />
}
function KpiCard({ k: k0, c, font, sel, onClick }) {
  const k = { ...KDEF, ...k0 }, up = c && c.delta != null && c.delta >= 0
  return (
    <div className={'kcard' + (sel ? ' sel' : '')} style={{ background: k.bg, fontFamily: font + ', sans-serif', textAlign: k.align, borderColor: k.border, borderRadius: k.radius }} onClick={onClick}>
      <div className="kt" style={{ fontSize: k.tsize, color: k.tcolor }}>{k.title}</div>
      <div className="kv" style={{ fontSize: `min(${k.size}px, 14cqw)`, color: k.color, fontWeight: k.weight }}>{c ? k.pre + fmtNum(c.value, k.nf, k.dec) + k.suf : '-'}</div>
      <div className="ks" style={{ color: k.tcolor, minHeight: 16 }}>{k.sub}</div>
      <div className="kd" style={{ color: up ? '#16a34a' : '#dc2626' }}>{k.cmp && c && c.delta != null ? `${up ? '▲' : '▼'} ${fmtNum(Math.abs(c.delta), 'id', 1)}% vs periode sebelumnya` : ''}</div>
      <div className="kb">
        {k.spark && c && c.series.length > 1 && <Spark s={c.series.map(q => q.v)} color={k.color} />}
        {k.target > 0 && c && <div className="kp"><div className="lb"><div style={{ width: Math.min(100, c.value / k.target * 100) + '%', background: k.color }} /></div><span>{fmtNum(c.value / k.target * 100, 'id', 0)}% dari target</span></div>}
      </div>
    </div>
  )
}
function KpiTile({ t, d0, font }) {
  const c = useMemo(() => (d0 ? kpiCalc(t.k, mkFd(mkD(d0, t.calc || [], t.tov || {}), t.flt || [])) : null), [d0, t])
  return <KpiCard k={t.k} c={c} font={font} sel={false} onClick={() => {}} />
}
function drawKpi(g, k0, c, x0, y0, W, H, f) {
  const k = { ...KDEF, ...k0 }, ax = k.align === 'center' ? x0 + W / 2 : k.align === 'right' ? x0 + W - 16 : x0 + 16
  g.textBaseline = 'top'; g.textAlign = k.align
  g.fillStyle = k.bg; g.strokeStyle = k.border; g.beginPath(); g.roundRect(x0, y0, W, H, k.radius); g.fill(); g.stroke()
  g.fillStyle = k.tcolor; g.font = `500 ${k.tsize}px ${f}`; g.fillText(k.title, ax, y0 + 14)
  const vs = Math.min(k.size, W * 0.14), vy = y0 + 14 + k.tsize + 6
  g.fillStyle = k.color; g.font = `${k.weight} ${vs}px ${f}`; g.fillText(c ? k.pre + fmtNum(c.value, k.nf, k.dec) + k.suf : '-', ax, vy)
  if (k.sub) { g.fillStyle = k.tcolor; g.font = `400 12px ${f}`; g.fillText(k.sub, ax, vy + vs * 1.15) }
  if (k.cmp && c && c.delta != null) { g.fillStyle = c.delta >= 0 ? '#16a34a' : '#dc2626'; g.font = `400 12px ${f}`; g.fillText(`${c.delta >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(c.delta), 'id', 1)}% vs periode sebelumnya`, ax, y0 + H - 78) }
  if (k.spark && c && c.series.length > 1) {
    const v = c.series.map(q => q.v), mn = Math.min(...v), r = Math.max(...v) - mn || 1
    g.strokeStyle = k.color; g.lineWidth = 2; g.beginPath()
    v.forEach((y, j) => { const px = x0 + 16 + j / (v.length - 1) * (W - 32), py = y0 + H - 28 - (y - mn) / r * 26; j ? g.lineTo(px, py) : g.moveTo(px, py) }); g.stroke()
  }
  if (k.target > 0 && c) { g.fillStyle = '#eee'; g.fillRect(x0 + 16, y0 + H - 14, W - 32, 6); g.fillStyle = k.color; g.fillRect(x0 + 16, y0 + H - 14, (W - 32) * Math.min(1, c.value / k.target), 6) }
  g.textAlign = 'left'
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

const NAMES = { title: 'Judul & subjudul', legend: 'Legend', axis: 'Sumbu', color: 'Warna', label: 'Label', filter: 'Filter data', cols: 'Kolom & tipe', ref: 'Label data & garis', source: 'Tempel / link data', export: 'Export & simpan', kstyle: 'Gaya kartu KPI', dtitle: 'Judul dashboard' }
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
  return <div className="float" style={{ left: p.x, top: p.y, zIndex: z }} onMouseDown={onFocus}><div className="fh" onMouseDown={down}><b>{title}</b><button onClick={onClose}>×</button></div><div className="fb">{children}</div></div>
}

export default function App() {
  const [d0, setD] = useState(null), [x, setX] = useState(null), [ysel, setYsel] = useState(new Set())
  const [type, setType] = useState('bar'), [st, setSt] = useState(DEF), [pops, setPops] = useState([])
  const [ld, setLd] = useState(null), [fmt, setFmt] = useState('png'), [scale, setScale] = useState(2), [sz, setSz] = useState({ w: 800, h: 520 }), [adding, setAdding] = useState(false), [selL, setSelL] = useState(0), [showTable, setShowTable] = useState(true), [sw, setSw] = useState(340), [page, setPage] = useState(0), [gmode, setGmode] = useState('asli'), [mode, setMode] = useState('chart'), [kpis, setKpis] = useState([]), [ksel, setKsel] = useState(0)
  const el = useRef(), chart = useRef(), addRef = useRef(false)
  const [flt, setFlt] = useState([]), [cby, setCby] = useState(''), [calc, setCalc] = useState([]), [tov, setTov] = useState({}), [zm, setZm] = useState({}), [hv, setHv] = useState(0)
  const [cn, setCn] = useState(''), [ce, setCe] = useState(''), [cerr, setCerr] = useState(''), [paste, setPaste] = useState(''), [url, setUrl] = useState(''), [esz, setEsz] = useState('auto'), [cw, setCw] = useState(1200), [ch, setCh] = useState(800)
  const H = useRef({ s: [], i: -1 }), lock = useRef(0)
  const [tiles, setTiles] = useState([]), [dsel, setDsel] = useState(null), [dtitle, setDt] = useState('Dashboard'), [dsub, setDs] = useState(''), [dbg, setDbg] = useState('#f5f6fa'), [editId, setEditId] = useState(null), [dst, setDst] = useState(DST)
  const focusPop = n => setZm(m => ({ ...m, [n]: Math.max(20, ...Object.values(m)) + 1 }))
  const setPop = n => { setPops(a => (a.includes(n) ? a : [...a, n])); focusPop(n) }
  const togPop = n => (pops.includes(n) ? setPops(a => a.filter(q => q !== n)) : setPop(n))
  const closePop = n => setPops(a => a.filter(q => q !== n))
  const d = useMemo(() => mkD(d0, calc, tov), [d0, calc, tov])
  const fd = useMemo(() => mkFd(d, flt), [d, flt])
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
    setD(nd); setX(nx); setYsel(new Set(yy)); setPage(0); setGmode('asli'); setTiles([]); setDsel(null); setEditId(null); setFlt([]); setCby(''); setCalc([]); setTov({}); setKpis([mkKpi(nd)]); setKsel(0); setType(recommend(nd, nx, yy.length).list[0] || 'bar')
  }
  const parseJson = t => {
    let j; try { j = JSON.parse(t) } catch { return alert('File JSON tidak valid.') }
    if (j && j.rows && j.h) {
      load(j.h, j.rows); if (j.cfg) restore(j.cfg); if (j.kpis) setKpis(j.kpis); setTiles((j.tiles || []).map(t => (j.v >= 3 ? t : { ...t, span: Math.min(12, (t.span || 3) * 2) })))
      if (j.dash) { setDt(j.dash.dtitle || 'Dashboard'); setDs(j.dash.dsub || ''); setDbg(j.dash.dbg || '#f5f6fa'); if (j.dash.dst) setDst({ ...DST, ...j.dash.dst }) }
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
  const addK = () => { setKpis(a => [...a, { ...mkKpi(d), title: 'KPI baru' }]); setKsel(kpis.length) }
  const delK = () => { setKpis(a => a.filter((_, i) => i !== ksel)); setKsel(0) }
  const exportKpi = () => {
    const W = 280, H = 180, G = 16, C = Math.min(3, kpis.length), R = Math.ceil(kpis.length / C), S = 2
    const cv = document.createElement('canvas'); cv.width = (C * (W + G) + G) * S; cv.height = (R * (H + G) + G) * S
    const g = cv.getContext('2d'); g.scale(S, S); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height)
    kpis.forEach((k, i) => drawKpi(g, k, kpiCalc(k, fd), G + (i % C) * (W + G), G + Math.floor(i / C) * (H + G), W, H, st.font + ', sans-serif'))
    save(cv.toDataURL('image/png'), 'kpi.png')
  }
  const clear = () => { setKpis([]); setD(null); setX(null); setYsel(new Set()); setFlt([]); setCby(''); setCalc([]); setTov({}); document.getElementById('f').value = '' }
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
  const cfg = { x, ys: [...ysel], type, st, gmode, flt, cby, calc, tov }, cj = JSON.stringify(cfg)
  const saveProject = () => saveText(JSON.stringify({ v: 3, h: d0 && d0.h, rows: d0 && d0.rows, cfg, kpis, tiles, dash: { dtitle, dsub, dbg, dst } }), 'application/json', 'proyek-chart.json')
  const restore = c => { setX(c.x); setYsel(new Set(c.ys)); setType(c.type); setSt({ ...DEF, ...c.st }); setGmode(c.gmode || 'asli'); setFlt(c.flt || []); setCby(c.cby || ''); setCalc(c.calc || []); setTov(c.tov || {}) }
  const saveText = (txt, mime, name) => { const u = URL.createObjectURL(new Blob([txt], { type: mime })); save(u, name); setTimeout(() => URL.revokeObjectURL(u), 1500) }
  const undo = () => { const h = H.current; if (h.i > 0) { h.i--; lock.current = Date.now() + 700; restore(JSON.parse(h.s[h.i])); setHv(v => v + 1) } }
  const redo = () => { const h = H.current; if (h.i < h.s.length - 1) { h.i++; lock.current = Date.now() + 700; restore(JSON.parse(h.s[h.i])); setHv(v => v + 1) } }
  useEffect(() => { H.current = { s: [], i: -1 } }, [d0])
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
  const autoLayout = () => setTiles(ts => {
    const out = []; let i = 0
    while (i < ts.length) {
      if (ts[i].kind === 'kpi') { let j = i; while (j < ts.length && ts[j].kind === 'kpi' && j - i < 4) j++; for (let q = i; q < j; q++) out.push({ ...ts[q], span: 12 / (j - i), h: 190 }); i = j }
      else if (ts[i + 1] && ts[i + 1].kind === 'chart') { out.push({ ...ts[i], span: 6, h: 360 }, { ...ts[i + 1], span: 6, h: 360 }); i += 2 }
      else { out.push({ ...ts[i], span: 12, h: 380 }); i++ }
    }
    return out
  })
  const startResize = (e, t, mode) => {
    e.preventDefault(); e.stopPropagation(); setDsel(t.id)
    const gap = 16, cw = (document.querySelector('.dgrid').clientWidth - gap * 11) / 12
    const sx = e.clientX, sy = e.clientY, sh = t.h, w0 = document.getElementById('tile-' + t.id).getBoundingClientRect().width
    const mv = ev => {
      const q = {}
      if (mode.includes('w')) q.span = Math.max(2, Math.min(12, Math.round((w0 + ev.clientX - sx + gap) / (cw + gap))))
      if (mode.includes('h')) q.h = Math.max(120, Math.min(1000, Math.round((sh + ev.clientY - sy) / 10) * 10))
      setTiles(a => a.map(o => (o.id === t.id ? { ...o, ...q } : o)))
    }
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  const nid = () => Math.random().toString(36).slice(2, 8)
  const addTile = (kind, k) => { const id = nid(); setTiles(a => [...a, kind === 'kpi' ? { id, kind, k, flt, calc, tov, span: 3, h: 190 } : { id, kind, cfg: { ...JSON.parse(cj), ref: { w: sz.w, h: sz.h } }, span: 6, h: 360 }]); setDsel(id) }
  const addAllKpi = () => kpis.forEach(k => addTile('kpi', k))
  const editTile = t => { restore(t.cfg); setEditId(t.id); setMode('chart') }
  const updateTile = () => { setTiles(a => a.map(o => (o.id === editId ? { ...o, cfg: { ...JSON.parse(cj), ref: { w: sz.w, h: sz.h } } } : o))); setEditId(null); setMode('dash') }
  const delTile = id => { setTiles(a => a.filter(q => q.id !== id)); setDsel(null) }
  const dupTile = t => setTiles(a => { const i = a.findIndex(q => q.id === t.id), n = [...a]; n.splice(i + 1, 0, { ...t, id: nid() }); return n })
  const moveTile = (a, b) => setTiles(ts => { const i = ts.findIndex(q => q.id === a), j = ts.findIndex(q => q.id === b); if (i < 0 || j < 0 || i === j) return ts; const n = [...ts], [it] = n.splice(i, 1); n.splice(j, 0, it); return n })
  const moveBy = (id, dl) => setTiles(ts => { const i = ts.findIndex(q => q.id === id), j = i + dl; if (j < 0 || j >= ts.length) return ts; const n = [...ts]; [n[i], n[j]] = [n[j], n[i]]; return n })
  const exportDash = async () => {
    const root = document.getElementById('dash'), R = root.getBoundingClientRect(), S = 2, f = st.font + ', sans-serif'
    const cv = document.createElement('canvas'); cv.width = R.width * S; cv.height = R.height * S
    const g = cv.getContext('2d'); g.scale(S, S); g.fillStyle = dbg; g.fillRect(0, 0, R.width, R.height); g.textBaseline = 'top'
    const hy = root.querySelector('.dh').getBoundingClientRect().top - R.top, ff2 = (dst.font || st.font) + ', sans-serif'
    drawRich(g, dtitle, 24, hy, R.width - 48, { size: dst.tsize, color: dst.tcolor, weight: 600, font: ff2, align: dst.align })
    if (dsub) drawRich(g, dsub, 24, hy + dtitle.split('\n').length * dst.tsize * 1.2 + 4, R.width - 48, { size: dst.ssize, color: dst.scolor, weight: 400, font: ff2, align: dst.align })
    for (const t of tiles) {
      const r = document.getElementById('tile-' + t.id).getBoundingClientRect(), x0 = r.left - R.left, y0 = r.top - R.top
      if (t.kind === 'kpi') drawKpi(g, t.k, kpiCalc(t.k, mkFd(mkD(d0, t.calc || [], t.tov || {}), t.flt || [])), x0, y0, r.width, r.height, f)
      else if (DR[t.id]) {
        const im = new Image(); im.src = DR[t.id].getDataURL({ pixelRatio: S, backgroundColor: '#fff' }); await im.decode()
        g.save(); g.beginPath(); g.roundRect(x0, y0, r.width, r.height, 14); g.clip(); g.drawImage(im, x0, y0, r.width, r.height); g.restore()
        g.strokeStyle = '#e5e5e5'; g.beginPath(); g.roundRect(x0, y0, r.width, r.height, 14); g.stroke()
      }
    }
    save(cv.toDataURL('image/png'), 'dashboard.png')
  }
  const applyTheme = k => { const t = THEMES[k]; setSt(o => ({ ...o, ...t, xLc: t.textColor, yLc: t.textColor, xNc: t.textColor, yNc: t.textColor })) }
  const uniq = c => [...new Set(d.rows.map(r => r[c]))].filter(v => v !== '' && v != null)
  const addF = c => { const t = d.t[c]; setFlt(a => [...a, t === 'angka' ? { col: c, t: 'num', min: '', max: '' } : t === 'tanggal' ? { col: c, t: 'tgl', min: '', max: '' } : { col: c, t: 'kat', vals: uniq(c) }]) }
  const updF = (i, q) => setFlt(a => a.map((f, j) => (j === i ? { ...f, ...q } : f)))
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
    <div className="app" style={{ "--sw": sw + "px" }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); e.dataTransfer.files[0]?.text().then(parse) }}>
      <aside>
        <h1>Chart Builder</h1>
        <div className="row" style={{ marginBottom: 12 }}><button className={mode === 'chart' ? 'on' : ''} onClick={() => setMode('chart')}>Chart</button><button className={mode === 'kpi' ? 'on' : ''} onClick={() => setMode('kpi')}>KPI</button><button className={mode === 'dash' ? 'on' : ''} onClick={() => setMode('dash')}>Dashboard{tiles.length ? ` (${tiles.length})` : ''}</button></div>
        <div className="drop" onClick={() => document.getElementById('f').click()}>Tarik file CSV / JSON ke mana saja di halaman ini, atau klik</div>
        <input id="f" type="file" accept=".csv,.tsv,.txt,.json" hidden onChange={e => e.target.files[0]?.text().then(parse)} />
        <div className="row">{d ? <button onClick={clear}>Clear</button> : <button onClick={() => parse(SAMPLE)}>Data contoh</button>}<button disabled={!d || !ys.length} onClick={swap}>Tukar baris ↔ kolom</button></div>
        <div className="row"><button className={pops.includes('source') ? 'on' : ''} onClick={() => togPop('source')}>Tempel / link data</button></div>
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
          const k = kpis[ksel]; if (!k) return null
          const up = q => setKpis(a => a.map((o, i) => (i === ksel ? { ...o, ...q } : o)))
          const hasDate = d.h.some(h => d.t[h] === 'tanggal')
          return <>
            <h2>Kartu KPI</h2>
            <div className="row"><button onClick={addK}>+ Tambah KPI</button><button disabled={kpis.length < 2} onClick={delK}>Hapus</button></div>
            <div className="row"><button className={pops.includes('kstyle') ? 'on' : ''} onClick={() => togPop('kstyle')}>Gaya kartu</button></div>
            <div className="row"><button onClick={() => addTile('kpi', k)}>+ Kartu ini ke dashboard</button><button onClick={addAllKpi}>Semua KPI</button></div>
            <F l="Judul"><input type="text" value={k.title} onChange={e => up({ title: e.target.value })} /></F>
            <F l="Kolom"><select value={k.col} onChange={e => up({ col: e.target.value })}>{d.h.filter(h => k.agg === 'count' || d.t[h] === 'angka').map(h => <option key={h}>{h}</option>)}</select></F>
            <F l="Agregasi"><select value={k.agg} onChange={e => up({ agg: e.target.value })}>{Object.entries(AGG).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F>
            {hasDate && <div className="row"><F l="Nilai utama"><select value={k.basis} onChange={e => up({ basis: e.target.value })}><option value="all">Keseluruhan</option><option value="last">Periode terakhir</option></select></F><F l="Periode"><select value={k.per} onChange={e => up({ per: e.target.value })}><option value="asli">Harian</option><option value="ym">Bulanan</option><option value="y">Tahunan</option></select></F></div>}
            <div className="row"><F l="Format angka"><select value={k.nf} onChange={e => up({ nf: e.target.value })}>{Object.entries(NFS).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F><F l="Desimal"><Num v={k.dec} max={4} on={v => up({ dec: v })} /></F></div>
            <div className="row"><F l="Ukuran angka (px)"><Num v={k.size} min={16} max={96} on={v => up({ size: v })} /></F><F l="Target (0 = mati)"><Num v={k.target} max={1e12} on={v => up({ target: v })} /></F></div>
            <F l="Warna angka"><Color v={k.color} on={v => up({ color: v })} /></F>
            <F l="Warna kartu"><Color v={k.bg} on={v => up({ bg: v })} /></F>
            {hasDate && <label className="f"><input type="checkbox" checked={k.cmp} onChange={e => up({ cmp: e.target.checked })} /> Bandingkan dengan periode sebelumnya</label>}
            {hasDate && <label className="f"><input type="checkbox" checked={k.spark} onChange={e => up({ spark: e.target.checked })} /> Sparkline</label>}
          </>
        })()}
        {mode === 'dash' && (() => {
          const t = tiles.find(q => q.id === dsel), upT = q => setTiles(a => a.map(o => (o.id === dsel ? { ...o, ...q } : o))), upK = q => upT({ k: { ...t.k, ...q } })
          return <>
            <h2>Dashboard</h2>
            <div className="row"><button className={pops.includes('dtitle') ? 'on' : ''} onClick={() => togPop('dtitle')}>Judul & subjudul</button><button disabled={!tiles.length} onClick={autoLayout}>Rapikan otomatis</button></div>
            <F l="Warna latar"><Color v={dbg} on={setDbg} /></F>
            <div className="row"><button className="on" disabled={!tiles.length} onClick={exportDash}>Download PNG</button><button disabled={!tiles.length} onClick={() => window.print()}>Cetak / PDF</button></div>
            <div className="row"><button onClick={saveProject}>Simpan proyek</button></div>
            {t && <>
              <h2>Tile terpilih</h2>
              <div className="row"><F l="Lebar (kolom 2–12)"><Num v={t.span} min={2} max={12} on={v => upT({ span: v })} /></F><F l="Tinggi (px)"><Num v={t.h} min={140} max={900} on={v => upT({ h: v })} /></F></div>
              <div className="row"><button onClick={() => moveBy(t.id, -1)}>↑ Naik</button><button onClick={() => moveBy(t.id, 1)}>↓ Turun</button></div>
              <div className="row">{t.kind === 'chart' && <button onClick={() => editTile(t)}>Edit di Chart</button>}<button onClick={() => dupTile(t)}>Duplikat</button><button onClick={() => delTile(t.id)}>Hapus</button></div>
              {t.kind === 'kpi' && <>
                <h2>Kartu KPI</h2>
                <F l="Judul"><input type="text" value={t.k.title} onChange={e => upK({ title: e.target.value })} /></F>
                <div className="row"><F l="Ukuran angka (px)"><Num v={t.k.size} min={16} max={96} on={v => upK({ size: v })} /></F><F l="Warna angka"><Color v={t.k.color} on={v => upK({ color: v })} /></F></div>
                <F l="Warna kartu"><Color v={t.k.bg} on={v => upK({ bg: v })} /></F>
                <KpiStyle k={t.k} up={upK} />
              </>}
            </>}
          </>
        })()}
      </aside>
      <div className="rz" onMouseDown={startRz} />
      <div className="stage">
        <div className="box" ref={el} style={{ display: mode === 'chart' ? 'block' : 'none' }} />
        {mode === 'chart' && ins && <div className="insight">{ins}</div>}
        <div className="row bar" style={{ display: mode === 'chart' ? 'flex' : 'none' }}>
          <button disabled={H.current.i <= 0} onClick={undo} title="Undo (Ctrl+Z)">↶ Undo</button>
          <button disabled={H.current.i >= H.current.s.length - 1} onClick={redo} title="Redo (Ctrl+Y)">↷ Redo</button>
          <button className={pops.includes('export') ? 'on' : ''} disabled={!built} onClick={() => togPop('export')}>Export & simpan</button>
          {d && (editId ? <><button className="on" onClick={updateTile}>Perbarui tile</button><button onClick={() => setEditId(null)}>Batal edit</button></> : <button onClick={() => addTile('chart')}>+ Ke dashboard</button>)}
          {d && <button onClick={() => setShowTable(t => !t)}>{showTable ? 'Table On' : 'Table Off'}</button>}
          <span className="hint">{d ? '' : 'Upload CSV, tempel data, atau pakai data contoh untuk mulai.'}</span>
        </div>
        {mode === 'kpi' && <>
          <div className="kboard">
            {!d && <div className="hint">Upload CSV atau pakai data contoh untuk mulai.</div>}
            {d && kpis.map((k, i) => <KpiCard key={i} k={k} c={kpiCalc(k, fd)} font={st.font} sel={i === ksel} onClick={() => setKsel(i)} />)}
          </div>
          {d && <div className="row bar"><button className="on" onClick={exportKpi}>Download PNG</button><button onClick={() => setShowTable(t => !t)}>{showTable ? 'Table On' : 'Table Off'}</button></div>}
        </>}
        {mode === 'dash' && <div id="dash" className="dash" style={{ background: dbg }}>
          <div className="dh" style={{ textAlign: dst.align, fontFamily: (dst.font || st.font) + ', sans-serif' }} onClick={() => setPop('dtitle')}>
            <div className="dtt" style={{ fontSize: dst.tsize, color: dst.tcolor }}><RichText text={dtitle} /></div>
            {dsub && <div className="dss" style={{ fontSize: dst.ssize, color: dst.scolor }}><RichText text={dsub} /></div>}
          </div>
          {!tiles.length && <div className="hint">Dashboard masih kosong. Buat chart di mode Chart lalu klik "+ Ke dashboard", atau tambahkan kartu dari mode KPI.</div>}
          <div className="dgrid">
            {tiles.map(t => (
              <div key={t.id} id={'tile-' + t.id} className={'tile' + (t.kind === 'kpi' ? ' kpi' : '') + (t.id === dsel ? ' sel' : '')} style={{ gridColumn: 'span ' + t.span, height: t.h }} onClick={() => setDsel(t.id)} onDragOver={e => e.preventDefault()} onDrop={e => { e.stopPropagation(); const id = e.dataTransfer.getData('tile'); if (id) moveTile(id, t.id) }}>
                <div className="tt"><span draggable onDragStart={e => e.dataTransfer.setData('tile', t.id)} title="Tarik untuk memindah">⠿</span>{t.kind === 'chart' && <span onClick={() => editTile(t)} title="Edit">✎</span>}<span onClick={() => delTile(t.id)} title="Hapus">×</span></div>
                {t.kind === 'chart' ? <ChartTile t={t} d0={d0} /> : <KpiTile t={t} d0={d0} font={st.font} />}
                <div className="rw" onMouseDown={e => startResize(e, t, 'w')} /><div className="rb" onMouseDown={e => startResize(e, t, 'h')} /><div className="rc" onMouseDown={e => startResize(e, t, 'wh')} />
              </div>
            ))}
          </div>
        </div>}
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
            <div className="row"><select value="" onChange={e => e.target.value && addF(e.target.value)}><option value="">+ Tambah filter pada kolom…</option>{d.h.filter(h => !flt.some(f => f.col === h)).map(h => <option key={h}>{h}</option>)}</select><button disabled={!flt.length} onClick={() => setFlt([])}>Reset semua</button></div>
            {flt.map((f, i) => <div className="sec" key={f.col}>
              <div className="row"><b>{f.col}</b><button onClick={() => setFlt(a => a.filter((_, j) => j !== i))}>Hapus</button></div>
              {f.t === 'kat' && <>
                <div className="row"><button onClick={() => updF(i, { vals: uniq(f.col) })}>Pilih semua</button><button onClick={() => updF(i, { vals: [] })}>Kosongkan</button></div>
                <div className="fl">{uniq(f.col).slice(0, 200).map(v => <label key={v} className="chk"><input type="checkbox" checked={f.vals.includes(v)} onChange={e => updF(i, { vals: e.target.checked ? [...f.vals, v] : f.vals.filter(q => q !== v) })} />{v}</label>)}</div>
              </>}
              {f.t === 'num' && <div className="row"><F l="Min"><input type="number" value={f.min} onChange={e => updF(i, { min: e.target.value })} /></F><F l="Maks"><input type="number" value={f.max} onChange={e => updF(i, { max: e.target.value })} /></F></div>}
              {f.t === 'tgl' && <div className="row"><F l="Dari"><input type="date" value={f.min} onChange={e => updF(i, { min: e.target.value })} /></F><F l="Sampai"><input type="date" value={f.max} onChange={e => updF(i, { max: e.target.value })} /></F></div>}
            </div>)}
            <div className="stat">{fd.rows.length} dari {d.rows.length} baris dipakai</div>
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
          {n === 'kstyle' && kpis[ksel] && <KpiStyle k={kpis[ksel]} up={q => setKpis(a => a.map((o, i) => (i === ksel ? { ...o, ...q } : o)))} />}
          {n === 'dtitle' && <>
            <F l="Judul"><RichInput v={dtitle} rows={2} on={setDt} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={dst.tsize} min={12} max={80} on={v => sd('tsize', v)} /></F><F l="Warna"><Color v={dst.tcolor} on={v => sd('tcolor', v)} /></F></div>
            <F l="Subjudul"><RichInput v={dsub} rows={2} on={setDs} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={dst.ssize} min={8} max={40} on={v => sd('ssize', v)} /></F><F l="Warna"><Color v={dst.scolor} on={v => sd('scolor', v)} /></F></div>
            <div className="row"><F l="Rata"><select value={dst.align} onChange={e => sd('align', e.target.value)}><option value="left">Kiri</option><option value="center">Tengah</option><option value="right">Kanan</option></select></F><F l="Font"><select value={dst.font} onChange={e => sd('font', e.target.value)}><option value="">Ikut chart</option>{FONTS.map(f => <option key={f}>{f}</option>)}</select></F></div>
          </>}
        </Floating>
      ))}
    </div>
  )
}