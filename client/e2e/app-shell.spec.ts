import { expect, test } from '@playwright/test'

test('login, dashboard, and primary navigation work at this viewport', async ({ page }) => {
  let authenticated = false

  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname

    if (path === '/api/health') {
      await route.fulfill({ json: { ok: true } })
      return
    }
    if (path === '/api/health/db') {
      await route.fulfill({ json: { ok: true, database: 'connected' } })
      return
    }
    if (path === '/api/auth/login' && request.method() === 'POST') {
      authenticated = true
      await route.fulfill({
        json: {
          ok: true,
          user: { id: 1, username: 'owner-test', full_name: 'Pemilik Uji', role: 'OWNER' },
        },
      })
      return
    }
    if (path === '/api/auth/me') {
      if (authenticated) {
        await route.fulfill({
          json: {
            ok: true,
            user: { id: 1, username: 'owner-test', full_name: 'Pemilik Uji', role: 'OWNER' },
          },
        })
      } else {
        await route.fulfill({ status: 401, json: { ok: false, message: 'Belum masuk' } })
      }
      return
    }
    if (path === '/api/dashboard/summary') {
      await route.fulfill({
        json: {
          ok: true,
          as_of: '2026-12-03',
          retail_sales_today: 0,
          purchases_month: 0,
          supplier_credit_receivables: 0,
          distributor_receivables: 0,
          expenses_month: 0,
          net_profit_month: 0,
          inventory_value: 0,
          warehouse_inventory_value: 0,
          consignment_inventory_value: 0,
          damaged_inventory_value: 0,
        },
      })
      return
    }
    if (path === '/api/admin/sales-reports') {
      await route.fulfill({ json: { ok: true, reports: [] } })
      return
    }
    if (path === '/api/admin/payments') {
      await route.fulfill({ json: { ok: true, payments: [] } })
      return
    }
    if (path === '/api/admin/shortage-claims') {
      await route.fulfill({ json: { ok: true, claims: [] } })
      return
    }

    await route.fulfill({
      json: {
        ok: true,
        products: [],
        locations: [],
        suppliers: [],
        accounts: [],
        items: [],
        data: [],
      },
    })
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Masuk ke Akun' })).toBeVisible()

  const password = page.locator('input[autocomplete="current-password"]')
  await password.fill('test-password')
  await page.getByRole('button', { name: 'Tampilkan password' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Sembunyikan password' }).click()
  await expect(password).toHaveAttribute('type', 'password')

  await page.getByLabel('Username / Email / Nomor telepon').fill('owner-test')
  await page.getByLabel('Kode usaha (opsional jika identitas login unik)').fill('UMI-001')
  await page.getByRole('button', { name: 'Masuk' }).click()

  await expect(page.getByRole('heading', { name: 'Selamat datang, Pemilik Uji' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ringkasan keuangan' })).toBeVisible()

  if (test.info().project.name.startsWith('mobile')) {
    await page.getByRole('button', { name: 'Buka menu' }).click()
  }

  await page.getByRole('button', { name: 'Barang & Stok' }).click()
  await page.getByRole('button', { name: 'Produk & Persediaan' }).click()
  await expect(page.locator('main h1')).toHaveText('Produk & Persediaan')
})
