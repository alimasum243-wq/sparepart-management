import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const purchases = readFileSync(new URL('../src/features/purchasing/Purchases.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('purchasing UI copy is tenant-neutral and uses the selected warehouse name', () => {
  assert.doesNotMatch(purchases, /Sukoanyar|KAK ALI|Umiyati/);
  assert.match(purchases, /warehouse\?\.location_name \|\| 'Gudang Utama'/);
  assert.match(purchases, /memperbarui harga modal rata-rata/);
});

test('purchasing empty states guide users to create required master data', () => {
  assert.ok(purchases.includes('Belum ada data produk. Tambahkan produk terlebih dahulu di menu Produk & Persediaan, lalu kembali ke sini untuk mencatat pembelian.'));
  assert.ok(purchases.includes('Belum ada data pemasok. Tambahkan pemasok pertama Anda untuk mulai mencatat pembelian.'));
  assert.ok(purchases.includes("onNavigate?.('Produk & Persediaan')"));
  assert.ok(purchases.includes('setSupplierModalOpen(true)'));
  assert.ok(purchases.includes('{supplierModalOpen && ('));
  assert.ok(purchases.includes('onClick={createSupplier}'));
  assert.ok(purchases.includes('Muat ulang'));
  assert.ok(app.includes('<Purchases token={token} onNavigate={setActivePage}/>'));
  assert.doesNotMatch(purchases, /Impor belanja KAK ALI|data Excel yang sudah diterima/);
});
