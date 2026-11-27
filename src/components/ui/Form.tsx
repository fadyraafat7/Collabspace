import { ChevronDown, Eye, EyeOff, type LucideIcon } from 'lucide-react'
import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '@/lib/utils'

const controlBase =
  'min-w-0 rounded-[7px] border border-line bg-white text-sm text-ink outline-none transition-colors ' +
  'placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/10 ' +
  'disabled:cursor-not-allowed disabled:bg-surface disabled:opacity-60 ' +
  'aria-invalid:border-danger aria-invalid:ring-2 aria-invalid:ring-danger/10'

function ErrorText({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs text-danger">
      {children}
    </p>
  )
}

interface FloatingInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  icon?: LucideIcon
  error?: string
  ref?: Ref<HTMLInputElement>
}

/** Outlined input with the label sitting on the border — the auth screens' field style. */
export function FloatingInput({ label, icon: Icon, error, type, className, id, ref, ...rest }: FloatingInputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  return (
    <div>
      <div className="relative">
        <label
          htmlFor={inputId}
          className="absolute -top-2 left-2 z-10 bg-white px-1 text-xs leading-4 text-body"
        >
          {label}
        </label>
        {Icon && (
          <Icon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
        )}
        <input
          id={inputId}
          ref={ref}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={cn(controlBase, 'h-11 w-full px-3', Icon && 'pl-10', isPassword && 'pr-10', className)}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:text-ink"
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      <ErrorText id={`${inputId}-error`}>{error}</ErrorText>
    </div>
  )
}

interface FieldShellProps {
  label: string
  error?: string
  hint?: string
  required?: boolean
  className?: string
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode
}

function FieldShell({ label, error, hint, required, className, children }: FieldShellProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined })}
      {hint && !error && <p className="mt-1.5 text-xs text-body">{hint}</p>}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  )
}

interface CommonProps {
  label: string
  error?: string
  hint?: string
  wrapperClassName?: string
}

export function Input({
  label,
  error,
  hint,
  wrapperClassName,
  className,
  ...rest
}: CommonProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} required={rest.required} className={wrapperClassName}>
      {(a11y) => <input {...a11y} className={cn(controlBase, 'h-10 w-full px-3', className)} {...rest} />}
    </FieldShell>
  )
}

export function Textarea({
  label,
  error,
  hint,
  wrapperClassName,
  className,
  ...rest
}: CommonProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} required={rest.required} className={wrapperClassName}>
      {(a11y) => <textarea rows={3} {...a11y} className={cn(controlBase, 'w-full resize-y px-3 py-2.5', className)} {...rest} />}
    </FieldShell>
  )
}

export function Select({
  label,
  error,
  hint,
  wrapperClassName,
  className,
  children,
  ...rest
}: CommonProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} required={rest.required} className={wrapperClassName}>
      {(a11y) => (
        <select {...a11y} className={cn(controlBase, 'h-10 w-full px-2.5', className)} {...rest}>
          {children}
        </select>
      )}
    </FieldShell>
  )
}

/** Compact unlabeled select for toolbars; `aria-label` is required. */
export function FilterSelect({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { 'aria-label': string }) {
  return (
    <select className={cn(controlBase, 'h-9 px-2.5 text-[13px]', className)} {...rest}>
      {children}
    </select>
  )
}

interface CheckListProps<T extends number | string> {
  label: string
  options: { value: T; label: string; sub?: string }[]
  value: T[]
  onChange: (value: T[]) => void
  empty?: string
}

/** Scrollable multi-select rendered as checkboxes. */
export function CheckList<T extends number | string>({ label, options, value, onChange, empty }: CheckListProps<T>) {
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium text-ink">
        {label}
        {value.length > 0 && <span className="ml-1.5 font-normal text-body">({value.length} selected)</span>}
      </legend>
      <div className="scrollbar-thin max-h-40 overflow-y-auto rounded-[7px] border border-line">
        {options.length === 0 && <p className="px-3 py-3 text-[13px] text-body">{empty ?? 'Nothing to choose from yet.'}</p>}
        {options.map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-surface has-checked:bg-primary-soft/60"
          >
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={value.includes(o.value)}
              onChange={() => toggle(o.value)}
            />
            <span className="min-w-0 flex-1 truncate">{o.label}</span>
            {o.sub && <span className="shrink-0 text-xs text-body">{o.sub}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Outlined pill dropdown used for the page's filter and sort controls. */
export function PillSelect({ children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { 'aria-label': string; children: ReactNode }) {
  return (
    <div className={cn('relative', className)}>
      <select
        className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-ink/25 bg-transparent pr-9 pl-3.5 text-[13px] font-medium text-ink outline-none hover:border-ink/40 focus:border-primary focus:ring-2 focus:ring-primary/10"
        {...rest}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink" aria-hidden />
    </div>
  )
}
