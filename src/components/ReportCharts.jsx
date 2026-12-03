// Grafik laporan penjualan (tambahan dosen). SVG murni, dihitung dari pesanan selesai pada periode terpilih.
import { rupiah } from '../utils'

const COLORS = ['#C8281E', '#0F766E', '#7C3AED', '#CA8A04', '#2563EB', '#BE185D']
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const ymd = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'jt' : n >= 1e3 ? Math.round(n / 1e3) + 'rb' : String(n))
const top = (obj, key, n = 6) => Object.values(obj).sort((a, b) => b[key] - a[key]).slice(0, n)

function build(orders, from, to) {
  const days = {}
  for (let t = new Date(from + 'T00:00:00'), end = new Date(to + 'T00:00:00'), n = 0; t <= end && n < 400; t.setDate(t.getDate() + 1), n++) days[ymd(t)] = { label: ymd(t).slice(8) + '/' + ymd(t).slice(5, 7), total: 0, orders: 0 }
  const hours = Array.from({ length: 24 }, (_, i) => ({ label: String(i), orders: 0 }))
  const wk = HARI.map((label) => ({ label, orders: 0, total: 0 }))
  const prod = {}, pay = {}, size = {}, flav = {}, cust = {}
  const add = (m, k, o) => { m[k] = m[k] || { label: k, qty: 0, total: 0, orders: 0 }; m[k].qty += o.qty || 0; m[k].total += o.total || 0; m[k].orders += o.orders || 0 }
  for (const o of orders) {
    const dt = new Date(o.created_at), total = Number(o.total)
    const d = days[ymd(dt)]
    if (d) { d.total += total; d.orders++ }
    hours[dt.getHours()].orders++
    wk[dt.getDay()].orders++; wk[dt.getDay()].total += total
    add(pay, o.payment_method || 'Lainnya', { total, orders: 1 })
    add(cust, o.customer || 'Tamu', { total, orders: 1 })
    for (const i of o.items || []) {
      const v = { qty: Number(i.qty), total: Number(i.subtotal) }
      add(prod, i.product_name || 'Lainnya', v)
      if (i.size_label) add(size, i.size_label, v)
      if (i.flavor) add(flav, i.flavor, v)
    }
  }
  return {
    daily: Object.values(days), hours, wk,
    prodQty: top(prod, 'qty'), prodRev: top(prod, 'total'), size: top(size, 'qty'), flav: top(flav, 'qty'),
    pay: top(pay, 'total'), cust: top(cust, 'total', 5),
  }
}

const Card = ({ title, wide, children }) => (
  <section className="panel rc-card" style={wide ? { gridColumn: '1 / -1' } : undefined}>
    <h4>{title}</h4>{children}
  </section>
)

// Garis / kolom (vertikal). series: [{label, v, tip}]
function Cols({ data, line, color = COLORS[0], h = 130 }) {
  const W = 560, L = 40, R = 8, T = 8, B = 20
  const max = Math.max(...data.map((d) => d.v), 1)
  const bw = (W - L - R) / data.length
  const cx = (i) => L + bw * i + bw / 2
  const y = (v) => T + (h - T - B) * (1 - v / max)
  const step = Math.ceil(data.length / 10)
  return (
    <svg viewBox={`0 0 ${W} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img">
      {[0, 1].map((t) => (<g key={t}>
        <line x1={L} x2={W - R} y1={y(max * t)} y2={y(max * t)} stroke="var(--hair)" />
        <text x={L - 4} y={y(max * t) + 3} fontSize="9" textAnchor="end" fill="var(--tx-3)">{short(Math.round(max * t))}</text>
      </g>))}
      {line && <polyline fill="none" stroke={color} strokeWidth="2" points={data.map((d, i) => `${cx(i)},${y(d.v)}`).join(' ')} />}
      {data.map((d, i) => (<g key={i}>
        {line ? <circle cx={cx(i)} cy={y(d.v)} r="2.8" fill={color}><title>{d.tip}</title></circle>
          : <rect x={cx(i) - Math.max(bw * 0.32, 1)} width={Math.max(bw * 0.64, 2)} y={y(d.v)} height={Math.max(h - B - y(d.v), 0)} rx="2" fill={color}><title>{d.tip}</title></rect>}
        {i % step === 0 && <text x={cx(i)} y={h - 6} fontSize="9" textAnchor="middle" fill="var(--tx-3)">{d.label}</text>}
      </g>))}
    </svg>
  )
}

// Batang horizontal. val: fungsi nilai, fmt: format teks
function HBars({ data, val, fmt, color }) {
  if (!data.length) return <Empty />
  const max = Math.max(...data.map(val), 1)
  return data.map((d) => (
    <div key={d.label} className="rc-row" title={`${d.label}: ${fmt(val(d))}`}>
      <span>{d.label}</span>
      <div><i style={{ width: `${(val(d) / max) * 100}%`, background: color }} /></div>
      <b>{fmt(val(d))}</b>
    </div>
  ))
}

function Donut({ data }) {
  const sum = data.reduce((a, d) => a + d.total, 0)
  if (!sum) return <Empty />
  const r = 36, c = 2 * Math.PI * r
  const starts = data.map((_, i) => data.slice(0, i).reduce((a, d) => a + (d.total / sum) * c, 0))
  return (
    <div className="rc-donut">
      <svg viewBox="0 0 100 100" width="96" height="96" role="img" aria-label="Metode pembayaran">
        <g transform="rotate(-90 50 50)">{data.map((d, i) => (
          <circle key={d.label} cx="50" cy="50" r={r} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="16"
            strokeDasharray={`${(d.total / sum) * c} ${c}`} strokeDashoffset={-starts[i]}><title>{`${d.label}: ${rupiah(d.total)}`}</title></circle>
        ))}</g>
      </svg>
      <ul>{data.map((d, i) => (
        <li key={d.label}><i style={{ background: COLORS[i % COLORS.length] }} />{d.label} · {Math.round((d.total / sum) * 100)}% · {d.orders} pesanan</li>
      ))}</ul>
    </div>
  )
}

const Empty = () => <p style={{ color: 'var(--tx-3)', margin: 0, fontSize: 13 }}>Belum ada data.</p>

export default function ReportCharts({ orders = [], from, to }) {
  if (!orders.length) return <section className="panel"><p style={{ margin: 0, color: 'var(--tx-3)' }}>Belum ada pesanan selesai pada periode ini, jadi grafik belum tampil.</p></section>
  const g = build(orders, from, to)
  const qty = (d) => d.qty, tot = (d) => d.total, ord = (d) => d.orders
  const pcs = (n) => n + ' pcs'
  return (<>
    <style>{`
      .rc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:16px}
      .rc-card{padding:12px 14px;margin:0}
      .rc-card h4{margin:0 0 8px;font-size:13px;color:var(--tx-2);font-weight:600}
      .rc-row{display:flex;align-items:center;gap:8px;margin:5px 0;font-size:12px}
      .rc-row>span{width:84px;flex:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .rc-row>div{flex:1;background:var(--hair-2);border-radius:3px;height:10px}
      .rc-row>div>i{display:block;height:100%;border-radius:3px}
      .rc-row>b{flex:none;min-width:62px;text-align:right;font-weight:600}
      .rc-donut{display:flex;align-items:center;gap:12px}
      .rc-donut ul{list-style:none;margin:0;padding:0;font-size:12px}
      .rc-donut li{margin:3px 0}
      .rc-donut li i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px}
      @media print{.rc-grid{grid-template-columns:repeat(2,1fr)}}
    `}</style>
    <div className="rc-grid">
      <Card title="Pendapatan per hari" wide><Cols line data={g.daily.map((d) => ({ label: d.label, v: d.total, tip: `${d.label}: ${rupiah(d.total)} (${d.orders} pesanan)` }))} /></Card>
      <Card title="Jumlah pesanan per hari"><Cols color={COLORS[4]} data={g.daily.map((d) => ({ label: d.label, v: d.orders, tip: `${d.label}: ${d.orders} pesanan` }))} /></Card>
      <Card title="Pesanan per hari dalam seminggu"><Cols color={COLORS[2]} data={g.wk.map((d) => ({ label: d.label, v: d.orders, tip: `${d.label}: ${d.orders} pesanan, ${rupiah(d.total)}` }))} /></Card>
      <Card title="Pesanan per jam"><Cols color={COLORS[3]} data={g.hours.map((d) => ({ label: d.label, v: d.orders, tip: `Jam ${d.label}: ${d.orders} pesanan` }))} /></Card>
      <Card title="Metode pembayaran"><Donut data={g.pay} /></Card>
      <Card title="Produk terlaris (jumlah)"><HBars data={g.prodQty} val={qty} fmt={pcs} color={COLORS[1]} /></Card>
      <Card title="Produk terlaris (pendapatan)"><HBars data={g.prodRev} val={tot} fmt={rupiah} color={COLORS[0]} /></Card>
      <Card title="Ukuran terjual">{g.size.length ? <HBars data={g.size} val={qty} fmt={pcs} color={COLORS[2]} /> : <Empty />}</Card>
      <Card title="Varian rasa terjual">{g.flav.length ? <HBars data={g.flav} val={qty} fmt={pcs} color={COLORS[3]} /> : <Empty />}</Card>
      <Card title="Pelanggan teratas"><HBars data={g.cust} val={tot} fmt={rupiah} color={COLORS[5]} /></Card>
      <Card title="Pesanan per pelanggan"><HBars data={g.cust} val={ord} fmt={(n) => n + 'x'} color={COLORS[4]} /></Card>
    </div>
  </>)
}
