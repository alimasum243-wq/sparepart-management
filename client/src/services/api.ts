export const API = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? `${window.location.protocol}//${window.location.hostname}:4000` : '')

export async function parseApiResponse(response: Response) {
  const contentType = response.headers.get('content-type') || ''
  const body = await response.text()

  if (!contentType.toLowerCase().includes('application/json')) {
    const isHtml = /^\s*<!doctype\s+html|^\s*<html/i.test(body)
    const reason = isHtml
      ? 'Server mengembalikan halaman HTML, bukan JSON. Endpoint API kemungkinan salah atau backend belum ter-deploy.'
      : 'Server mengembalikan format yang bukan JSON.'
    throw new Error(`${reason} (HTTP ${response.status}). Periksa konfigurasi API/deployment Enzonic.`)
  }

  try {
    return JSON.parse(body)
  } catch {
    throw new Error(`Respons JSON server rusak (HTTP ${response.status}).`)
  }
}

export async function request(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.headers || {}),
      ...(token && token !== 'cookie' ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json'
    }
  })
  const data = await parseApiResponse(response)
  if (!response.ok || data.ok === false) throw new Error(data.message || 'Permintaan gagal.')
  return data
}
