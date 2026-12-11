import { useState, useEffect, useRef, useMemo } from 'react'
import * as echarts from 'echarts'
import Papa from 'papaparse'
import './styles.css'

const PAL = ['#4f46e5','#06b6d4','#f43f5e','#f59e0b','#10b981','#8b5cf6','#ec4899','#84cc16','#0ea5e9','#f97316','#14b8a6','#a855f7']
const FONTS = ['Poppins','Inter','Georgia','Courier New','Arial']
const TYPES = { bar:'Bar', stack:'Stacked bar', hbar:'Bar horizontal', line:'Line', step:'Step line', area:'Area', sarea:'Stacked area', scatter:'Scatter', bubble:'Bubble', pie:'Pie', doughnut:'Doughnut', rose:'Rose', radar:'Radar', funnel:'Funnel', treemap:'Treemap', boxplot:'Boxplot' }
const ROUND = ['pie','doughnut','rose','funnel','treemap']
const SAMPLE = 'Bulan,Pemasukan,Pengeluaran,Tabungan\n2026-01-01,5200000,3900000,1300000\n2026-02-01,5200000,4100000,1100000\n2026-03-01,5600000,3700000,1900000\n2026-04-01,5400000,4500000,900000\n2026-05-01,6000000,4200000,1800000\n2026-06-01,6100000,4800000,1300000'
const DEF = { title:'Judul chart', titleSize:22, titleAlign:'left', titleColor:'#111111', subtitle:'', subSize:13, subColor:'#777777', font:'Poppins', textSize:12, textColor:'#444444', axisColor:'#999999', gridColor:'#eeeeee', bg:'#ffffff', legend:true, legendPos:'bottom', legendColor:'#444444', legendSize:12, grid:true, lineWidth:3, colors:PAL, xName:'', yName:'', xLs:12, xLc:'#444444', xLb:false, xLw:110, xNs:13, xNc:'#444444', xNb:false, yLs:12, yLc:'#444444', yLb:false, yLw:110, yNs:13, yNc:'#444444', yNb:false, m:{ t:80, r:30, b:60, l:30 }, labels:[], agg:'sum', nf:'id', dec:0 }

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
  const { m, raw } = aggRows(d.rows, x, ys, st.agg)
  let keys = [...m.keys()]
  if (d.order) keys = d.order.filter(k => m.has(k))
  else if (d.t[x] === 'tanggal') keys.sort((a, b) => Date.parse(a) - Date.parse(b))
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
  const AX = (a, A) => {
    const isc = A.type === 'category' && keys.length <= 30, w0 = st[a + 'Lw'] || undefined
    const w = isc && a === 'x' && w0 ? Math.max(30, Math.min(w0, (sz.w - M.l - M.r) / keys.length - 8)) : w0
    return { axisLabel: { color: st[a + 'Lc'], fontSize: st[a + 'Ls'], fontWeight: st[a + 'Lb'] ? 700 : 400, fontFamily: ff, width: w, overflow: 'break', interval: isc ? 0 : 'auto', formatter: A.type === 'value' ? v => fmtNum(v, st.nf, st.dec) : undefined }, nameTextStyle: { color: st[a + 'Nc'], fontSize: st[a + 'Ns'], fontWeight: st[a + 'Nb'] ? 700 : 400, fontFamily: ff } }
  }
  if (o.xAxis) o.xAxis = { ...o.xAxis, ...AX('x', o.xAxis) }
  if (o.yAxis) o.yAxis = { ...o.yAxis, ...AX('y', o.yAxis) }
  return { o, n, names }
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

const NAMES = { title: 'Judul & subjudul', legend: 'Legend', axis: 'Sumbu', color: 'Warna', label: 'Label' }
let FP = null
function Floating({ title, onClose, children }) {
  const [p, setP] = useState(FP || { x: Math.max(20, window.innerWidth - 380), y: 90 })
  const down = e => {
    const sx = e.clientX - p.x, sy = e.clientY - p.y
    const mv = ev => { FP = { x: Math.max(0, ev.clientX - sx), y: Math.max(0, ev.clientY - sy) }; setP(FP) }
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  return <div className="float" style={{ left: p.x, top: p.y }}><div className="fh" onMouseDown={down}><b>{title}</b><button onClick={onClose}>×</button></div><div className="fb">{children}</div></div>
}

export default function App() {
  const [d, setD] = useState(null), [x, setX] = useState(null), [ysel, setYsel] = useState(new Set())
  const [type, setType] = useState('bar'), [st, setSt] = useState(DEF), [pop, setPop] = useState(null)
  const [ld, setLd] = useState(null), [fmt, setFmt] = useState('png'), [scale, setScale] = useState(2), [sz, setSz] = useState({ w: 800, h: 520 }), [adding, setAdding] = useState(false), [selL, setSelL] = useState(0), [showTable, setShowTable] = useState(true), [sw, setSw] = useState(340), [page, setPage] = useState(0), [gmode, setGmode] = useState('asli'), [mode, setMode] = useState('chart'), [kpis, setKpis] = useState([]), [ksel, setKsel] = useState(0)
  const el = useRef(), chart = useRef(), addRef = useRef(false)
  const set = (k, v) => setSt(s => ({ ...s, [k]: v })), setM = (k, v) => setSt(s => ({ ...s, m: { ...s.m, [k]: v } }))
  const ys = d ? d.h.filter(h => ysel.has(h) && h !== x && d.t[h] === 'angka') : []
  const rec = d ? recommend(d, x, ys.length) : { list: [], why: '' }
  const view = useMemo(() => {
    if (!d || !x || d.t[x] !== 'tanggal' || gmode === 'asli') return d
    const ord = new Map()
    const rows = d.rows.map(r => { const [l, k] = grp(r[x], gmode); ord.set(l, k); return { ...r, [x]: l } })
    return { ...d, rows, order: [...ord.entries()].sort((a, b) => a[1] - b[1]).map(e => e[0]) }
  }, [d, x, gmode])
  const cb = useMemo(() => ({ mv: (i, x, y) => setSt(s => ({ ...s, labels: s.labels.map((l, j) => (j === i ? { ...l, x, y } : l)) })), open: i => { setSelL(i); setPop('label') } }), [])
  const built = useMemo(() => d && buildOption(view, ys, x, type, st, sz, cb), [view, x, ysel, type, st, sz, cb])
  const numCols = (dd, xx) => dd.h.filter(c => c !== xx && dd.t[c] === 'angka')

  const load = (h, rows) => {
    const nd = mk(h, rows), nx = h.find(c => nd.t[c] !== 'angka') || h[0], yy = numCols(nd, nx)
    setD(nd); setX(nx); setYsel(new Set(yy)); setPage(0); setGmode('asli'); setKpis([mkKpi(nd)]); setKsel(0); setType(recommend(nd, nx, yy.length).list[0] || 'bar')
  }
  const parse = text => {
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
    const g = cv.getContext('2d'); g.scale(S, S); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.textBaseline = 'top'
    kpis.forEach((k, i) => {
      const c = kpiCalc(k, d), x0 = G + (i % C) * (W + G), y0 = G + Math.floor(i / C) * (H + G), f = st.font + ', sans-serif'
      g.fillStyle = k.bg; g.strokeStyle = '#e5e5e5'; g.beginPath(); g.roundRect(x0, y0, W, H, 12); g.fill(); g.stroke()
      g.fillStyle = '#777'; g.font = `500 13px ${f}`; g.fillText(k.title, x0 + 16, y0 + 14)
      g.fillStyle = k.color; g.font = `600 ${Math.min(k.size, 56)}px ${f}`; g.fillText(c ? fmtNum(c.value, k.nf, k.dec) : '-', x0 + 16, y0 + 38)
      if (k.cmp && c && c.delta != null) { g.fillStyle = c.delta >= 0 ? '#16a34a' : '#dc2626'; g.font = `500 12px ${f}`; g.fillText(`${c.delta >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(c.delta), 'id', 1)}% vs periode sebelumnya`, x0 + 16, y0 + 112) }
      if (k.spark && c && c.series.length > 1) {
        const v = c.series.map(q => q.v), mn = Math.min(...v), r = Math.max(...v) - mn || 1
        g.strokeStyle = k.color; g.lineWidth = 2; g.beginPath()
        v.forEach((y, j) => { const px = x0 + 16 + j / (v.length - 1) * (W - 32), py = y0 + 150 - (y - mn) / r * 22; j ? g.lineTo(px, py) : g.moveTo(px, py) }); g.stroke()
      }
      if (k.target > 0 && c) { g.fillStyle = '#eee'; g.fillRect(x0 + 16, y0 + H - 14, W - 32, 6); g.fillStyle = k.color; g.fillRect(x0 + 16, y0 + H - 14, (W - 32) * Math.min(1, c.value / k.target), 6) }
    })
    save(cv.toDataURL('image/png'), 'kpi.png')
  }
  const clear = () => { setKpis([]); setD(null); setX(null); setYsel(new Set()); document.getElementById('f').value = '' }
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
  const exportAs = () => {
    if (fmt === 'png' || fmt === 'jpg') save(chart.current.getDataURL({ type: fmt === 'jpg' ? 'jpeg' : 'png', pixelRatio: scale, backgroundColor: st.bg }), 'chart.' + fmt)
    else if (fmt === 'svg') {
      const c = echarts.init(null, null, { renderer: 'svg', ssr: true, width: el.current.clientWidth, height: el.current.clientHeight })
      c.setOption({ ...built.o, animation: false }); const s = c.renderToSVGString(); c.dispose()
      save('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s), 'chart.svg')
    } else if (fmt === 'csv') save('data:text/csv;charset=utf-8,' + encodeURIComponent(Papa.unparse(d.rows, { columns: [x, ...ys] })), 'data.csv')
    else save('data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify({ type, x, ys, style: st }, null, 2)), 'pengaturan-chart.json')
  }
  const setLabel = (i, k, v) => set('labels', st.labels.map((l, j) => (j === i ? { ...l, [k]: v } : l)))
  const cols = d ? [x, ...ys] : []
  const pages = d ? Math.max(1, Math.ceil(d.rows.length / PS)) : 1, pg = Math.min(page, pages - 1)
  const p0 = Math.max(0, Math.min(pg - 3, pages - 7)), pageList = Array.from({ length: Math.min(7, pages) }, (_, i) => p0 + i)

  return (
    <div className="app" style={{ "--sw": sw + "px" }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); e.dataTransfer.files[0]?.text().then(parse) }}>
      <aside>
        <h1>Chart Builder</h1>
        <div className="row" style={{ marginBottom: 12 }}><button className={mode === 'chart' ? 'on' : ''} onClick={() => setMode('chart')}>Chart</button><button className={mode === 'kpi' ? 'on' : ''} onClick={() => setMode('kpi')}>KPI</button></div>
        <div className="drop" onClick={() => document.getElementById('f').click()}>Tarik file CSV ke mana saja di halaman ini, atau klik</div>
        <input id="f" type="file" accept=".csv,.tsv,.txt" hidden onChange={e => e.target.files[0]?.text().then(parse)} />
        <div className="row">{d ? <button onClick={clear}>Clear</button> : <button onClick={() => parse(SAMPLE)}>Data contoh</button>}<button disabled={!d || !ys.length} onClick={swap}>Tukar baris ↔ kolom</button></div>
        {d && mode === 'chart' && <>
          <h2>Kolom</h2>
          <div className="zones">
            <div className="zone" onDragOver={e => e.preventDefault()} onDrop={dropX}><b>Sumbu X</b><span className="chip">{x}</span></div>
            <div className="zone" onDragOver={e => e.preventDefault()} onDrop={dropY}><b>Nilai Y</b>{ys.length ? <>{ys.slice(0, 6).map(h => <span className="chip" key={h}>{h}<i onClick={() => setY(h, false)}>×</i></span>)}{ys.length > 6 && <span className="chip">+{ys.length - 6}</span>}</> : <em>kosong</em>}</div>
          </div>
          {d.h.some(h => d.t[h] === 'tanggal') && <F l="Kelompok tanggal"><select value={gmode} disabled={d.t[x] !== 'tanggal'} onChange={e => setGmode(e.target.value)}><option value="asli">Per tanggal</option><option value="ym">Per bulan + tahun</option><option value="y">Per tahun</option><option value="m">Per bulan (semua tahun)</option><option value="dm">Per tanggal + bulan</option></select></F>}
          <div className="row"><button onClick={() => setYsel(new Set(numCols(d, x)))}>Pilih semua</button><button onClick={() => setYsel(new Set())}>Kosongkan</button></div>
          <div className="cols">
            {d.h.map(h => (
              <div className="crow" key={h} draggable onDragStart={e => drag(e, h)}>
                <input type="radio" name="x" title="Jadikan sumbu X" checked={x === h} onChange={() => setX(h)} />
                <input type="checkbox" title="Pakai sebagai nilai Y" disabled={d.t[h] !== 'angka' || h === x} checked={ysel.has(h) && h !== x} onChange={e => setY(h, e.target.checked)} />
                <span>{h}</span><small>{d.t[h]}</small>
              </div>
            ))}
          </div>
          <h2>Nilai</h2>
          <F l="Agregasi"><select value={st.agg} onChange={e => set('agg', e.target.value)}>{Object.entries(AGG).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F>
          <div className="row"><F l="Format angka"><select value={st.nf} onChange={e => set('nf', e.target.value)}>{Object.entries(NFS).map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></F><F l="Desimal"><Num v={st.dec} max={4} on={v => set('dec', v)} /></F></div>
          <h2>Jenis chart</h2>
          <div className="chips">{Object.entries(TYPES).map(([k, n]) => <button key={k} className={k === type ? 'on' : ''} onClick={() => setType(k)}>{rec.list.includes(k) ? '★ ' : ''}{n}</button>)}</div>
          <h2>Teks & label</h2>
          <div className="row"><button onClick={() => setPop('title')}>Judul</button><button onClick={() => setPop('legend')}>Legend</button><button onClick={() => setPop('axis')}>Sumbu</button></div>
          <div className="row"><button onClick={() => setPop('color')}>Warna</button><button className={adding ? 'on' : ''} onClick={() => setAdding(a => !a)}>{adding ? 'Klik posisi di chart…' : '+ Label'}</button></div>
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
      </aside>
      <div className="rz" onMouseDown={startRz} />
      <div className="stage">
        <div className="box" ref={el} style={{ display: mode === 'chart' ? 'block' : 'none' }} />
        <div className="row bar" style={{ display: mode === 'chart' ? 'flex' : 'none' }}>
          <select value={fmt} onChange={e => setFmt(e.target.value)}><option value="png">PNG</option><option value="jpg">JPG</option><option value="svg">SVG (vektor)</option><option value="csv">CSV (data dipakai)</option><option value="json">JSON (pengaturan)</option></select>
          {(fmt === 'png' || fmt === 'jpg') && <select value={scale} onChange={e => setScale(+e.target.value)}><option value={1}>Resolusi 1x</option><option value={2}>Resolusi 2x</option><option value={4}>Resolusi 4x</option></select>}
          <button className="on" disabled={!built} onClick={exportAs}>Download</button>
          {d && <button onClick={() => setShowTable(t => !t)}>{showTable ? "Table On" : "Table Off"}</button>}
          <span className="hint">{d ? '' : 'Upload CSV atau pakai data contoh untuk mulai.'}</span>
        </div>
        {mode === 'kpi' && <>
          <div className="kboard">
            {!d && <div className="hint">Upload CSV atau pakai data contoh untuk mulai.</div>}
            {d && kpis.map((k, i) => {
              const c = kpiCalc(k, d)
              return <div key={i} className={'kcard' + (i === ksel ? ' sel' : '')} style={{ background: k.bg, fontFamily: st.font + ', sans-serif' }} onClick={() => setKsel(i)}>
                <div className="kt">{k.title}</div>
                <div className="kv" style={{ fontSize: k.size, color: k.color }}>{c ? fmtNum(c.value, k.nf, k.dec) : '-'}</div>
                {k.cmp && c && c.delta != null && <div className="kd" style={{ color: c.delta >= 0 ? '#16a34a' : '#dc2626' }}>{c.delta >= 0 ? '▲' : '▼'} {fmtNum(Math.abs(c.delta), 'id', 1)}% vs periode sebelumnya</div>}
                {k.spark && c && c.series.length > 1 && <Spark s={c.series.map(q => q.v)} color={k.color} />}
                {k.target > 0 && c && <div className="kp"><div className="lb"><div style={{ width: Math.min(100, c.value / k.target * 100) + '%', background: k.color }} /></div><span>{fmtNum(c.value / k.target * 100, 'id', 0)}% dari target</span></div>}
              </div>
            })}
          </div>
          {d && <div className="row bar"><button className="on" onClick={exportKpi}>Download PNG</button><button onClick={() => setShowTable(t => !t)}>{showTable ? 'Table On' : 'Table Off'}</button></div>}
        </>}
        {d && showTable && <>
          <div className="tbl">
            <table><thead><tr><th>#</th>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{d.rows.slice(pg * PS, (pg + 1) * PS).map((r, i) => <tr key={i}><td className="idx">{pg * PS + i + 1}</td>{cols.map(c => <td key={c}>{r[c]}</td>)}</tr>)}</tbody></table>
          </div>
          <div className="pager">
            <span className="hint">{pg * PS + 1}–{Math.min((pg + 1) * PS, d.rows.length)} dari {d.rows.length} baris</span>
            <button disabled={pg === 0} onClick={() => setPage(0)}>«</button>
            <button disabled={pg === 0} onClick={() => setPage(pg - 1)}>‹</button>
            {pageList.map(q => <button key={q} className={q === pg ? 'on' : ''} onClick={() => setPage(q)}>{q + 1}</button>)}
            <button disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>›</button>
            <button disabled={pg >= pages - 1} onClick={() => setPage(pages - 1)}>»</button>
          </div>
        </>}
      </div>
      {ld && <div className="ov"><div className="pop"><h3>Memuat data…</h3><div className="hint">{ld.n.toLocaleString('id-ID')} baris</div><div className="lb"><div style={{ width: ld.p + '%' }} /></div><div className="hint">{Math.round(ld.p)}%</div></div></div>}
      {pop && (
        <Floating key={pop} title={NAMES[pop]} onClose={() => setPop(null)}>
          {pop === 'title' && <>
            <F l="Judul"><RichInput v={st.title} on={v => set('title', v)} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={st.titleSize} min={8} max={80} on={v => set('titleSize', v)} /></F><F l="Rata"><select value={st.titleAlign} onChange={e => set('titleAlign', e.target.value)}><option value="left">Kiri</option><option value="center">Tengah</option><option value="right">Kanan</option></select></F></div>
            <F l="Warna judul"><Color v={st.titleColor} on={v => set('titleColor', v)} /></F>
            <F l="Subjudul"><RichInput v={st.subtitle} on={v => set('subtitle', v)} /></F>
            <div className="row"><F l="Ukuran (px)"><Num v={st.subSize} min={8} max={40} on={v => set('subSize', v)} /></F><F l="Warna"><Color v={st.subColor} on={v => set('subColor', v)} /></F></div>
          </>}
          {pop === 'legend' && <>
            <label className="f"><input type="checkbox" checked={st.legend} onChange={e => set('legend', e.target.checked)} /> Tampilkan legend</label>
            <F l="Posisi"><select value={st.legendPos} onChange={e => set('legendPos', e.target.value)}><option value="top">Atas</option><option value="bottom">Bawah</option><option value="left">Kiri</option><option value="right">Kanan</option></select></F>
            <F l="Ukuran teks (px)"><Num v={st.legendSize} min={8} max={40} on={v => set('legendSize', v)} /></F>
            <F l="Warna teks legend"><Color v={st.legendColor} on={v => set('legendColor', v)} /></F>
          </>}
          {pop === 'axis' && ['x', 'y'].map(a => (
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
          {pop === 'color' && <>
            {[['bg', 'Latar chart'], ['textColor', 'Teks umum'], ['titleColor', 'Judul'], ['subColor', 'Subjudul'], ['legendColor', 'Teks legend'], ['axisColor', 'Garis sumbu'], ['gridColor', 'Garis grid']].map(([k, l]) => <F key={k} l={l}><Color v={st[k]} on={v => set(k, v)} /></F>)}
            <div className="sec"><b>{ROUND.includes(type) ? 'Warna potongan' : 'Warna seri (dan kotak legend)'}</b>
              {built && Array.from({ length: Math.min(built.n, 12) }, (_, i) => <F key={i} l={built.names[i]}><Color v={st.colors[i]} on={v => set('colors', st.colors.map((c, j) => (j === i ? v : c)))} /></F>)}
            </div>
          </>}
          {pop === 'label' && (() => {
            if (!st.labels.length) return null
            const i = selL < 0 || selL >= st.labels.length ? st.labels.length - 1 : selL, l = st.labels[i]
            return <>
              <F l="Teks"><RichInput v={l.text} rows={2} on={v => setLabel(i, 'text', v)} /></F>
              <div className="row"><F l="Ukuran (px)"><Num v={l.size} min={8} max={80} on={v => setLabel(i, 'size', v)} /></F><F l="Warna"><Color v={l.color} on={v => setLabel(i, 'color', v)} /></F></div>
              <button onClick={() => { set('labels', st.labels.filter((_, j) => j !== i)); setPop(null) }}>Hapus label</button>
            </>
          })()}
        </Floating>
      )}
    </div>
  )
}
