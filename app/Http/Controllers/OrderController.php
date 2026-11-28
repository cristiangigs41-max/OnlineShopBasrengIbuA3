<?php
namespace App\Http\Controllers;

use App\Models\Cart;
use App\Models\Order;
use App\Models\ProductSize;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class OrderController extends Controller
{
    public function index(Request $r)
    {
        $orders = Order::with(['items', 'payment'])->where('user_id', $r->user()->id)->latest()->get();
        return response()->json($orders->map->toApi());
    }

    const MIN_ORDER = 20000;

    public function checkout(Request $r)
    {
        $data = $r->validate([
            'phone' => ['required', 'regex:/^[0-9+]{9,15}$/'],
            'address' => 'required|string|min:10|max:500',
            // Area layanan: khusus Kota Prabumulih, Sumatera Selatan
            'latitude' => 'nullable|numeric|between:-3.56,-3.30',
            'longitude' => 'nullable|numeric|between:104.08,104.38',
            'payment_method' => ['required', Rule::in(['Transfer Bank', 'QRIS', 'COD (Bayar di Tempat)'])],
            // Transfer Bank & QRIS wajib bukti bayar; COD tidak perlu.
            'proof' => ['nullable', 'required_unless:payment_method,COD (Bayar di Tempat)', 'image', 'max:3072'],
        ], [
            'latitude.between' => 'Lokasi antar harus berada di Kota Prabumulih, Sumatera Selatan.',
            'longitude.between' => 'Lokasi antar harus berada di Kota Prabumulih, Sumatera Selatan.',
            'proof.required_unless' => 'Bukti pembayaran wajib diunggah.',
            'proof.image' => 'Bukti pembayaran harus berupa gambar.',
            'proof.max' => 'Ukuran bukti pembayaran maksimal 3 MB.',
        ]);
        $proofPath = $r->hasFile('proof') && $data['payment_method'] !== 'COD (Bayar di Tempat)'
            ? $r->file('proof')->store('proofs', 'public') : null;

        $order = DB::transaction(function () use ($r, $data, $proofPath) {
            $cart = Cart::with('items')->where('user_id', $r->user()->id)->first();
            abort_if(! $cart || $cart->items->isEmpty(), 422, 'Keranjang kosong.');

            $total = 0;
            $lines = [];
            foreach ($cart->items as $ci) {
                $size = ProductSize::with('product')->lockForUpdate()->find($ci->product_size_id);
                abort_if(! $size || ! $size->product->is_active, 422, 'Ada produk yang sudah tidak tersedia.');
                abort_if($size->stock < $ci->qty, 422, "Stok {$size->product->name} {$size->label} tidak cukup.");
                $size->decrement('stock', $ci->qty);
                $sub = $size->price * $ci->qty;
                $total += $sub;
                $lines[] = [
                    'product_size_id' => $size->id, 'product_name' => $size->product->name, 'size_label' => $size->label,
                    'flavor' => $ci->flavor, 'qty' => $ci->qty, 'price' => $size->price, 'subtotal' => $sub,
                ];
            }

            abort_if($total < self::MIN_ORDER, 422, 'Minimum belanja Rp' . number_format(self::MIN_ORDER, 0, ',', '.') . '.');

            $order = Order::create([
                'code' => 'TMP', 'user_id' => $r->user()->id, 'phone' => $data['phone'],
                'address' => $data['address'], 'latitude' => $data['latitude'] ?? null, 'longitude' => $data['longitude'] ?? null, 'status' => 'Pending', 'total' => $total,
            ]);
            $order->update(['code' => 'A3-' . str_pad((string) $order->id, 4, '0', STR_PAD_LEFT)]);
            $order->items()->createMany($lines);
            $order->payment()->create(['method' => $data['payment_method'], 'amount' => $total, 'status' => 'Belum Dibayar', 'proof' => $proofPath]);
            $cart->items()->delete();
            return $order;
        });

        return response()->json($order->load(['items', 'payment', 'user'])->toApi(), 201);
    }
}
