import { useEffect, useState } from 'react'
import { api } from '../api'
import { mediaUrl } from '../api'
import { go, fdate, rupiah, isCod } from '../utils'
import Icon from '../components/Icon'

export default function MyOrders() {
  const [orders, setOrders] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { api('/orders').then(setOrders).catch((e) => setErr(e.message)) }, [])
  return (
    <div className="page"><div className="wrap"><h1>Pesanan saya</h1><p className="lede">Pantau status pesanan dari diproses sampai tiba.</p>
      {err && <div className="err">{err}</div>}
      {orders === null && !err ? <div className="loading" role="status"><span className="spin" />Memuat…</div> : orders && !orders.length ? (
        <div className="empty"><Icon n="receipt" s={36} /><h3>Belum ada pesanan</h3><p>Pesanan yang kamu buat akan muncul di sini.</p><button className="btn" onClick={() => go('/produk')}>Pesan sekarang</button></div>
      ) : (
        <div className="list">{(orders || []).map((o) => (
          <div className="order" key={o.id}>
            <div><span className="code">{o.code}</span><small>{fdate(o.created_at)} · {o.payment_method} ({o.payment_status}){o.proof && <> · <a className="proof-link" href={mediaUrl(o.proof)} target="_blank" rel="noreferrer">Bukti bayar</a></>}</small>
              <small>{o.latitude != null && <a className="proof-link" href={`https://www.google.com/maps?q=${o.latitude},${o.longitude}`} target="_blank" rel="noreferrer">Lihat lokasi di peta</a>}</small>
              {o.status === 'Dikirim' && isCod(o) && <div className="dp"><b>Pesanan sedang dikirim</b><small>Siapkan pembayaran tunai sesuai total pesanan untuk diserahkan ke pengantar.</small></div>}
              {isCod(o) && o.delivery_proof && <small><a className="proof-link" href={mediaUrl(o.delivery_proof)} target="_blank" rel="noreferrer">Bukti pembayaran COD</a></small>}
              <div style={{ marginTop: 10 }}>{o.items.map((it, i) => <small key={i}>{it.qty}× {it.product_name} {it.size_label} ({it.flavor})</small>)}</div></div>
            <div style={{ textAlign: 'right' }}><span className={'st ' + o.status}>{o.status}</span><div className="price" style={{ marginTop: 8 }}>{rupiah(o.total)}</div></div>
          </div>))}
        </div>
      )}
    </div></div>
  )
}
