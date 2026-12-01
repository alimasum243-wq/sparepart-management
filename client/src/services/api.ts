
export const API = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? `${window.location.protocol}//${window.location.hostname}:4000` : "")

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
  const data = await response.json().catch(() => ({ ok: false, message: 'Respons server tidak valid.' }))
  if (!response.ok || data.ok === false) throw new Error(data.message || 'Permintaan gagal.')
  return data
}

