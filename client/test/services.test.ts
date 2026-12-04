import assert from 'node:assert/strict';
import test from 'node:test';

import { csvCell, escapeHtml, money, formatDocStatus, formatAdjustmentType } from '../src/services/formatters.ts';
import { parseBankCsv } from '../src/services/bank-csv.ts';

test('money formats IDR without decimal fractions', () => {
  assert.equal(money(0).replace(/\u00a0/g, ' '), 'Rp 0');
  assert.equal(money(12500).replace(/\u00a0/g, ' '), 'Rp 12.500');
});

test('csvCell quotes cells and neutralizes spreadsheet formulas', () => {
  assert.equal(csvCell('normal'), '"normal"');
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(csvCell('  +100'), '"\'  +100"');
});

test('escapeHtml escapes all HTML-sensitive characters', () => {
  assert.equal(escapeHtml(`<b>"A&B"</b> 'ok'`), '&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt; &#39;ok&#39;');
  assert.equal(escapeHtml(null), '');
});

test('parseBankCsv parses comma-delimited transactions and optional fields', () => {
  const csv = [
    'Tanggal,Keterangan,Referensi,Debit,Kredit,Saldo',
    '2026-12-01,Setoran,REF-1,,150000,150000',
    '02/12/2026,"Pembelian, toko",REF-2,"25.000","",125000',
  ].join('\n');

  assert.deepEqual(parseBankCsv(csv), [
    {
      transaction_date: '2026-12-01',
      external_reference: 'REF-1',
      description: 'Setoran',
      debit: 0,
      credit: 150000,
      running_balance: 150000,
    },
    {
      transaction_date: '2026-12-02',
      external_reference: 'REF-2',
      description: 'Pembelian, toko',
      debit: 25000,
      credit: 0,
      running_balance: 125000,
    },
  ]);
});

test('parseBankCsv detects semicolon delimiters and Indonesian number formats', () => {
  const csv = [
    'Tanggal;Keterangan;Debit;Kredit',
    '03-12-2026;Biaya bank;1.250,50;',
    '04-12-2026;Setoran;;2.000,00',
  ].join('\r\n');

  assert.deepEqual(parseBankCsv(csv), [
    {
      transaction_date: '2026-12-03',
      external_reference: '',
      description: 'Biaya bank',
      debit: 1250.5,
      credit: 0,
      running_balance: null,
    },
    {
      transaction_date: '2026-12-04',
      external_reference: '',
      description: 'Setoran',
      debit: 0,
      credit: 2000,
      running_balance: null,
    },
  ]);
});

test('parseBankCsv rejects missing required headers', () => {
  assert.throws(
    () => parseBankCsv('Tanggal,Keterangan,Debit\n2026-12-01,Setoran,1000'),
    new RegExp('Header CSV perlu'),
  );
});

test('parseBankCsv rejects invalid dates and amounts', () => {
  assert.throws(
    () => parseBankCsv('Tanggal,Keterangan,Debit,Kredit\n2026/99/01,Setoran,1000,0'),
    new RegExp('Tanggal CSV tidak terbaca'),
  );
  assert.throws(
    () => parseBankCsv('Tanggal,Keterangan,Debit,Kredit\n2026-12-01,Setoran,abc,0'),
    new RegExp('Nominal CSV tidak terbaca'),
  );
});

test('document statuses and stock adjustment types use friendly Indonesian labels', () => {
  assert.deepEqual(['DRAFT','POSTED','CANCELLED','SUBMITTED','PENDING','APPROVED','REJECTED','OPEN','SETTLED','CLOSED'].map(formatDocStatus), ['Konsep','Tercatat','Dibatalkan','Menunggu Diperiksa','Menunggu Verifikasi','Disetujui','Ditolak','Belum Lunas','Lunas','Lunas']);
  assert.deepEqual(['OPNAME','OPENING','LOSS','DAMAGE','WRITE_OFF'].map(formatAdjustmentType), ['Hitung Stok Fisik (Opname)','Saldo Awal Stok','Barang Hilang','Pindah ke Barang Rusak','Hapus Stok Rusak']);
});
