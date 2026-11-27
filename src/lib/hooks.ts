import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { getErrorMessage, getFieldErrors } from '@/lib/api'

interface MutOptions<TData, TVars> {
  /** Query keys to refetch after success. */
  invalidate?: QueryKey[]
  success?: string | ((data: TData, vars: TVars) => string)
  onSuccess?: (data: TData, vars: TVars) => void
  /** Suppress the error toast (when the form shows field errors itself). */
  silent?: boolean
}

/** useMutation with the app's defaults: toast feedback and cache invalidation. */
export function useMut<TData, TVars = void>(fn: (vars: TVars) => Promise<TData>, opts: MutOptions<TData, TVars> = {}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      opts.invalidate?.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }))
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(data, vars) : opts.success)
      opts.onSuccess?.(data, vars)
    },
    onError: (error) => {
      // Field-level errors are rendered next to their inputs; only toast the rest.
      if (!opts.silent || !Object.keys(getFieldErrors(error)).length) toast.error(getErrorMessage(error))
    },
  })
  return { ...mutation, fieldErrors: mutation.error ? getFieldErrors(mutation.error) : {} }
}

export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | CollabSpace`
  }, [title])
}

/** The current time, refreshed every `intervalMs` so time-based labels stay current. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
