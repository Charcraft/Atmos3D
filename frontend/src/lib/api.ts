const API_BASE = import.meta.env.VITE_API_URL || '/api/v1'

export function getStoredToken(): string | null {
  return localStorage.getItem('atmos3d_token')
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem('atmos3d_token', token)
  } else {
    localStorage.removeItem('atmos3d_token')
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken()
  const headers = new Headers(options.headers || {})

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (!res.ok) {
    let detail = `Error HTTP ${res.status}`
    try {
      const errJson = await res.json()
      if (typeof errJson.detail === 'string') {
        detail = errJson.detail
      } else if (Array.isArray(errJson.detail)) {
        detail = errJson.detail.map((e: { msg?: string }) => e.msg).join('; ')
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail)
  }

  return res.json() as Promise<T>
}

export async function apiDownloadFile(path: string, fallbackFilename: string) {
  const token = getStoredToken()
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    let detail = `Error al descargar (${res.status})`
    try {
      const j = await res.json()
      if (j.detail) detail = j.detail
    } catch {
      // ignore
    }
    throw new Error(detail)
  }
  const blob = await res.blob()
  const disp = res.headers.get('Content-Disposition') || ''
  const match = disp.match(/filename="?([^"]+)"?/)
  const filename = match ? match[1] : fallbackFilename

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
