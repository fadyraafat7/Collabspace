import axios, { AxiosError } from 'axios'
import type { Meta, Paged } from '@/types'

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'https://collabspace.huma-volve.com/api/v1'

const TOKEN_KEY = 'collabspace.token'

/** "Remember me" keeps the token in localStorage; otherwise it lives for the tab session only. */
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY),
  set(token: string, remember: boolean) {
    this.clear()
    ;(remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
  },
}

export const api = axios.create({
  baseURL: API_URL,
  headers: { Accept: 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn
}

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    // An expired/revoked token on any non-auth call ends the session.
    if (error.response?.status === 401 && tokenStore.get() && !error.config?.url?.includes('/auth/login')) {
      tokenStore.clear()
      onUnauthorized?.()
    }
    return Promise.reject(error)
  },
)

interface ApiErrorBody {
  message?: string
  errors?: Record<string, string[]> | null
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    if (!error.response) return 'Cannot reach the server. Check your connection and try again.'
    const body = error.response.data
    const first = body?.errors && Object.values(body.errors)[0]?.[0]
    return first ?? body?.message ?? fallback
  }
  return error instanceof Error ? error.message : fallback
}

/** Field → first message, from a Laravel 422 response. */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (!axios.isAxiosError<ApiErrorBody>(error)) return {}
  const errors = error.response?.data?.errors
  if (!errors) return {}
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, v[0]]))
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function toMeta(v: unknown): Meta | null {
  if (!isObj(v) || v.current_page == null) return null
  const n = (x: unknown, d: number) => (Number.isFinite(Number(x)) ? Number(x) : d)
  const total = n(v.total, 0)
  const per_page = n(v.per_page, 15)
  return {
    current_page: n(v.current_page, 1),
    per_page,
    total,
    last_page: n(v.last_page, Math.max(1, Math.ceil(total / per_page))),
    unread_count: v.unread_count == null ? undefined : n(v.unread_count, 0),
  }
}

/**
 * List endpoints of this API come in several envelopes (plain array, Laravel
 * paginator, `{ data, meta }`, `{ items, pagination }`). Normalise them all.
 */
export function normalizeList<T>(body: unknown): Paged<T> {
  const root = isObj(body) ? body : {}
  const d = root.data ?? body
  if (Array.isArray(d)) return { items: d as T[], meta: toMeta(root.meta) }
  if (isObj(d)) {
    for (const key of ['data', 'items', 'results']) {
      if (Array.isArray(d[key])) {
        return { items: d[key] as T[], meta: toMeta(d.meta) ?? toMeta(d.pagination) ?? toMeta(d) ?? toMeta(root.meta) }
      }
    }
    const firstArray = Object.values(d).find(Array.isArray)
    if (firstArray) return { items: firstArray as T[], meta: toMeta(d.meta) ?? toMeta(root.meta) }
  }
  return { items: [], meta: null }
}

type Params = Record<string, unknown>

/** Drop empty filters so the backend doesn't validate blank strings. */
const clean = (params?: Params) =>
  params && Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null))

export const http = {
  get: <T>(url: string, params?: Params) => api.get(url, { params: clean(params) }).then((r) => r.data.data as T),
  list: <T>(url: string, params?: Params) =>
    api.get(url, { params: clean(params) }).then((r) => normalizeList<T>(r.data)),
  post: <T>(url: string, body?: unknown) => api.post(url, body).then((r) => r.data.data as T),
  put: <T>(url: string, body?: unknown) => api.put(url, body).then((r) => r.data.data as T),
  patch: <T>(url: string, body?: unknown) => api.patch(url, body).then((r) => r.data.data as T),
  del: (url: string) => api.delete(url).then(() => undefined),
}
