import { useQuery } from '@tanstack/react-query'
import {
  ArrowUpRight,
  CheckCheck,
  Copy,
  FolderKanban,
  Link2,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  ThumbsDown,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Avatar } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { getErrorMessage } from '@/lib/api'
import { useDocumentTitle } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'
import { dashboardApi, miscApi } from '@/lib/services'
import { cn, textOf } from '@/lib/utils'
import type { ID } from '@/types'

interface Turn {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: number
  /** The question an answer replies to, so it can be regenerated. */
  query?: string
  projectId?: ID | null
  actions?: string[]
  failed?: boolean
  disliked?: boolean
}

const STORE_KEY = 'collabspace.ai-chat'
const GREETING = "Hello! I'm your personal AI Assistant. How can I help you?"
const newId = () => Math.random().toString(36).slice(2)
const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/* ------------------------------ Markdown ------------------------------ */

/** Inline markdown: **bold**, *italic*, `code` and [links](url) / bare URLs. Builds elements, never HTML. */
function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+[^\s<.,;:!?)]))/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const key = `${keyBase}-${i++}`
    if (m[2] || m[3]) out.push(<strong key={key}>{m[2] ?? m[3]}</strong>)
    else if (m[4]) out.push(<em key={key}>{m[4]}</em>)
    else if (m[5]) out.push(<code key={key} className="rounded bg-surface px-1 py-0.5 font-mono text-[12px]">{m[5]}</code>)
    else {
      const href = m[7] ?? m[8]
      out.push(
        <a key={key} href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
          {m[6] ?? href}
        </a>,
      )
    }
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Block markdown: paragraphs, headings, bullet and numbered lists. */
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  const lines = text.replace(/\r/g, '').split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push(
        <p key={i} className="mt-1 font-semibold text-ink">
          {inline(heading[2], `h${i}`)}
        </p>,
      )
      i++
      continue
    }
    const listRe = /^\s*([-*•]|\d+[.)])\s+(.*)$/
    if (listRe.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: ReactNode[] = []
      while (i < lines.length && listRe.test(lines[i])) {
        items.push(<li key={i}>{inline(listRe.exec(lines[i])![2], `l${i}`)}</li>)
        i++
      }
      const List = ordered ? 'ol' : 'ul'
      blocks.push(
        <List key={`list${i}`} className={cn('space-y-1 pl-5', ordered ? 'list-decimal' : 'list-disc')}>
          {items}
        </List>,
      )
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !listRe.test(lines[i]) && !/^#{1,4}\s/.test(lines[i])) para.push(lines[i++])
    blocks.push(
      <p key={`p${i}`}>
        {para.map((l, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {inline(l, `p${i}-${j}`)}
          </Fragment>
        ))}
      </p>,
    )
  }
  return <div className="space-y-2">{blocks}</div>
}

/** Plain text for copying and reading aloud. */
const plain = (md: string) => md.replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^#{1,4}\s+/gm, '')

/* --------------------------- Suggested actions --------------------------- */

/** The API suggests actions in words ("View project Kanban board"); link the ones that map to a page. */
const ACTION_ROUTES: [RegExp, string][] = [
  [/kanban|task/i, '/tasks'],
  [/meeting/i, '/meetings'],
  [/report|analytic|progress/i, '/reports'],
  [/file|document/i, '/files'],
  [/team/i, '/teams'],
  [/chat|message/i, '/chats'],
  [/project/i, '/projects'],
]
const routeFor = (action: string) => ACTION_ROUTES.find(([re]) => re.test(action))?.[1]

/* ------------------------------- Speech ------------------------------- */

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}
type RecognitionCtor = new () => SpeechRecognitionLike
const Recognition: RecognitionCtor | undefined =
  typeof window !== 'undefined'
    ? ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition)
    : undefined

/** Dictation through the browser's speech recognition (Chrome, Edge, Safari). */
function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const rec = useRef<SpeechRecognitionLike | null>(null)
  const toggle = () => {
    if (!Recognition) return
    if (listening) return rec.current?.stop()
    const r = new Recognition()
    // Arabic speakers get Arabic recognition; everyone else their browser language.
    r.lang = navigator.language || 'en-US'
    r.interimResults = false
    r.continuous = false
    r.onresult = (e) => onText(Array.from(e.results, (res) => res[0]?.transcript ?? '').join(' '))
    r.onend = () => setListening(false)
    r.onerror = (e) => {
      setListening(false)
      if (e.error === 'not-allowed') toast.error('Allow microphone access to dictate.')
    }
    rec.current = r
    r.start()
    setListening(true)
  }
  useEffect(() => () => rec.current?.stop(), [])
  return { supported: !!Recognition, listening, toggle }
}

/* ------------------------------- Messages ------------------------------- */

const urlOnly = /^https?:\/\/\S+$/

function LinkCard({ url, at }: { url: string; at: number }) {
  let host = url
  let path = ''
  try {
    const u = new URL(url)
    host = u.hostname.replace(/^www\./, '')
    path = u.pathname === '/' ? '' : u.pathname
  } catch {
    /* keep the raw text */
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block w-72 max-w-full rounded-2xl bg-primary p-1.5 text-white">
      <span className="flex items-start gap-3 rounded-xl bg-[#3b2fc9] px-3 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{host}</span>
          <span className="block truncate text-[11px] text-white/70">{path || 'External link'}</span>
        </span>
        <Link2 className="size-4 shrink-0" aria-hidden />
      </span>
      <span className="flex items-center justify-between gap-2 px-1.5 pt-2 pb-1 text-[12px]">
        <span className="truncate">{url}</span>
        <span className="shrink-0 text-[10px] text-white/80">{clock(at)}</span>
      </span>
    </a>
  )
}

function AssistantAvatar() {
  return <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">CB</span>
}

function MessageTools({ turn, onRegenerate, onDislike, busy }: { turn: Turn; onRegenerate: () => void; onDislike: () => void; busy: boolean }) {
  const [speaking, setSpeaking] = useState(false)
  const speak = () => {
    if (!('speechSynthesis' in window)) return toast.error("Your browser can't read text aloud.")
    if (speaking) {
      window.speechSynthesis.cancel()
      return setSpeaking(false)
    }
    const u = new SpeechSynthesisUtterance(plain(turn.text))
    u.lang = /[؀-ۿ]/.test(turn.text) ? 'ar' : 'en-US'
    u.onend = () => setSpeaking(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
    setSpeaking(true)
  }
  const copy = () =>
    navigator.clipboard.writeText(plain(turn.text)).then(
      () => toast.success('Copied'),
      () => toast.error("Couldn't copy"),
    )
  const tool = 'flex size-8 items-center justify-center rounded-lg text-body hover:bg-white hover:text-ink disabled:opacity-40'
  return (
    <div className="mt-1.5 flex gap-1">
      <button type="button" onClick={speak} aria-label={speaking ? 'Stop reading' : 'Read aloud'} title={speaking ? 'Stop reading' : 'Read aloud'} className={tool}>
        {speaking ? <VolumeX className="size-[18px]" /> : <Volume2 className="size-[18px]" />}
      </button>
      <button type="button" onClick={copy} aria-label="Copy answer" title="Copy" className={tool}>
        <Copy className="size-[18px]" />
      </button>
      {turn.query && (
        <button type="button" onClick={onRegenerate} disabled={busy} aria-label="Regenerate answer" title="Regenerate" className={tool}>
          <RotateCcw className="size-[18px]" />
        </button>
      )}
      <button
        type="button"
        onClick={onDislike}
        aria-pressed={!!turn.disliked}
        aria-label="Not helpful"
        title="Not helpful (kept on this device)"
        className={cn(tool, turn.disliked && 'text-danger hover:text-danger')}
      >
        <ThumbsDown className={cn('size-[18px]', turn.disliked && 'fill-danger/15')} />
      </button>
    </div>
  )
}

function Bubble({ turn, me, children }: { turn: Turn; me?: { name?: string; avatar_url?: string | null }; children?: ReactNode }) {
  const mine = turn.role === 'user'
  return (
    <li className={cn('flex gap-3', mine ? 'justify-end' : 'justify-start')}>
      {!mine && <AssistantAvatar />}
      <div className={cn('flex max-w-[min(560px,80%)] min-w-0 flex-col', mine ? 'items-end' : 'items-start')}>
        {mine && urlOnly.test(turn.text.trim()) ? (
          <LinkCard url={turn.text.trim()} at={turn.at} />
        ) : (
          <div
            className={cn(
              'rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed break-words',
              turn.failed ? 'border-danger/20 bg-danger-soft text-danger' : 'border-line bg-white text-ink',
              mine && 'whitespace-pre-wrap',
            )}
          >
            {mine ? turn.text : <Markdown text={turn.text} />}
            <span className="float-right mt-1.5 ml-3 inline-flex items-center gap-1 text-[10px] text-body">
              {clock(turn.at)} <CheckCheck className="size-3.5" aria-hidden />
            </span>
          </div>
        )}
        {children}
      </div>
      {mine && <Avatar name={me?.name} src={me?.avatar_url} size="md" className="size-9 ring-0" />}
    </li>
  )
}

function TypingIndicator() {
  return (
    <li className="flex items-center gap-3" aria-label="The assistant is typing">
      <AssistantAvatar />
      <span className="flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 animate-bounce rounded-full bg-white" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </span>
    </li>
  )
}

/* ------------------------------- Page ------------------------------- */

function loadTurns(): Turn[] {
  try {
    const raw = sessionStorage.getItem(STORE_KEY)
    return raw ? (JSON.parse(raw) as Turn[]) : []
  } catch {
    return []
  }
}

/** The home screen: a chat with the workspace AI assistant (`POST /ai/ask`). */
export function AssistantPage() {
  useDocumentTitle('Collabspace AI')
  const { user } = useAuth()
  const projects = useProjectOptions()
  // Suggestions are built from what's live in the workspace.
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: () => dashboardApi.get(), staleTime: 5 * 60_000 })
  const [turns, setTurns] = useState<Turn[]>(loadTurns)
  const [text, setText] = useState('')
  const [projectId, setProjectId] = useState<ID | null>(null)
  const [menu, setMenu] = useState(false)
  const [pending, setPending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const dictation = useDictation((spoken) => setText((t) => (t ? `${t} ${spoken}` : spoken)))
  const [params, setParams] = useSearchParams()
  const handoff = useRef(false)

  // The conversation survives navigating away (for this browser tab).
  useEffect(() => {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(turns.slice(-60)))
  }, [turns])
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [turns.length, pending])
  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false)
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menu])

  /** Ask the API; `replaceId` regenerates an existing answer in place. */
  const ask = async (query: string, scope: ID | null, replaceId?: string) => {
    setPending(true)
    let answer: Turn
    try {
      const data = await miscApi.askAi(query, scope)
      answer = {
        id: replaceId ?? newId(),
        role: 'assistant',
        text: data?.answer || "I couldn't find an answer to that.",
        at: Date.now(),
        query,
        projectId: scope,
        actions: (data?.suggested_actions ?? []).map(textOf).filter(Boolean),
      }
    } catch (error) {
      answer = { id: replaceId ?? newId(), role: 'assistant', text: getErrorMessage(error, 'The assistant is unavailable right now. Please try again.'), at: Date.now(), query, projectId: scope, failed: true }
    }
    setTurns((t) => (replaceId ? t.map((x) => (x.id === replaceId ? answer : x)) : [...t, answer]))
    setPending(false)
  }

  const send = (raw: string) => {
    const query = raw.trim()
    if (!query || pending) return
    const greeting: Turn[] = turns.length ? [] : [{ id: newId(), role: 'assistant', text: GREETING, at: Date.now() }]
    setTurns((t) => [...t, ...greeting, { id: newId(), role: 'user', text: query, at: Date.now() }])
    setText('')
    void ask(query, projectId)
  }
  // A question typed into the dashboard's "Ask AI" card arrives as ?q= and is asked once.
  useEffect(() => {
    const q = params.get('q')
    if (!q) return
    // The guard lives in the timer: StrictMode runs this effect twice and cancels the first timer.
    const id = setTimeout(() => {
      if (handoff.current) return
      handoff.current = true
      setParams({}, { replace: true })
      send(q)
    }, 0)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    send(text)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(text)
    }
  }

  const scope = projects.data?.find((p) => p.id === projectId)
  const active = dashboard.data?.active_projects?.items ?? []
  const suggestions = [
    'Give me an executive summary of our workspace progress and upcoming deadlines.',
    'Are there any overdue tasks that require immediate attention?',
    ...(active[0] ? [`What is the sprint status of ${active[0].name}?`] : []),
  ]
  const empty = turns.length === 0

  return (
    <div className="relative flex h-[calc(100svh-7rem)] min-h-[520px] flex-col">
      {empty && (
        <>
          <div
            className="pointer-events-none absolute top-0 left-1/2 size-[420px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(0,90,251,0.07),transparent)]"
            aria-hidden
          />
          <h1 className="relative text-2xl font-semibold tracking-tight text-ink">Collabspace AI</h1>
        </>
      )}

      <div className="scrollbar-thin relative -mx-1 flex-1 overflow-y-auto px-1 py-4" aria-live="polite">
        {empty ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="mb-5 flex size-14 items-center justify-center rounded-xl border-2 border-primary bg-white text-primary">
              <Sparkles className="size-6" aria-hidden />
            </span>
            <p className="text-2xl font-medium text-ink">
              Hi {user?.name?.split(' ')[0] ?? 'There'}{' '}
              <span role="img" aria-label="waving hand">
                👋
              </span>
            </p>
            <p className="mt-3 text-base text-ink">Start chatting with Collabspace</p>
            <div className="mt-6 flex max-w-2xl flex-wrap justify-center gap-2">
              {suggestions.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] text-ink transition-colors hover:border-primary hover:text-primary">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="mx-auto max-w-4xl space-y-5">
            {turns.map((t, i) => (
              <Bubble key={t.id} turn={t} me={user ?? undefined}>
                {t.role === 'assistant' && !!t.actions?.length && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {t.actions.map((a) => {
                      const to = routeFor(a)
                      return to ? (
                        <Link key={a} to={to} className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary-soft px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary hover:text-white">
                          {a} <ArrowUpRight className="size-3" />
                        </Link>
                      ) : (
                        <button key={a} onClick={() => send(a)} className="rounded-full border border-line bg-white px-2.5 py-1 text-[11px] text-ink hover:border-primary hover:text-primary">
                          {a}
                        </button>
                      )
                    })}
                  </div>
                )}
                {t.role === 'assistant' && i > 0 && (
                  <MessageTools
                    turn={t}
                    busy={pending}
                    onRegenerate={() => t.query && void ask(t.query, t.projectId ?? null, t.id)}
                    onDislike={() => setTurns((all) => all.map((x) => (x.id === t.id ? { ...x, disliked: !x.disliked } : x)))}
                  />
                )}
              </Bubble>
            ))}
            {pending && <TypingIndicator />}
          </ul>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={onSubmit} className="relative shrink-0 rounded-2xl border border-line bg-white px-4 pt-3 pb-3 shadow-card focus-within:border-primary/40">
        {scope && (
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary-soft py-1 pr-1.5 pl-2.5 text-[11px] font-medium text-primary">
            <FolderKanban className="size-3.5" /> {scope.name}
            <button type="button" onClick={() => setProjectId(null)} aria-label="Ask about the whole workspace" className="rounded-full p-0.5 hover:bg-white">
              <X className="size-3" />
            </button>
          </span>
        )}
        <div className={cn('flex gap-2', empty ? 'flex-col' : 'flex-row-reverse items-start')}>
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={empty ? 2 : 3}
            placeholder={empty ? 'Ask me anything about your projects, tasks and meetings…' : 'Message to ChatBot...'}
            aria-label="Message"
            className="max-h-40 min-h-12 w-full flex-1 resize-none bg-transparent text-sm leading-relaxed text-ink outline-none placeholder:text-ink/70"
          />
          {!empty && <div className="pt-0.5"><ScopeMenu menuRef={menuRef} open={menu} setOpen={setMenu} projects={projects.data ?? []} projectId={projectId} setProjectId={setProjectId} onClear={() => setTurns([])} /></div>}
        </div>
        <div className="mt-2 flex items-center gap-2">
          {empty && <ScopeMenu menuRef={menuRef} open={menu} setOpen={setMenu} projects={projects.data ?? []} projectId={projectId} setProjectId={setProjectId} />}
          <span className="ml-auto" />
          {dictation.supported && (
            <button
              type="button"
              onClick={dictation.toggle}
              aria-pressed={dictation.listening}
              aria-label={dictation.listening ? 'Stop dictation' : 'Dictate'}
              title={dictation.listening ? 'Stop dictation' : 'Dictate'}
              className={cn(
                'flex size-9 items-center justify-center rounded-full border transition-colors',
                dictation.listening ? 'animate-pulse border-danger bg-danger-soft text-danger' : 'border-line text-ink hover:bg-surface',
              )}
            >
              {dictation.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={!text.trim() || pending}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-[13px] font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            Submit <Send className="size-4" />
          </button>
        </div>
      </form>
    </div>
  )
}

/** The "+" menu: scope questions to one project, or clear the conversation. */
function ScopeMenu({
  menuRef,
  open,
  setOpen,
  projects,
  projectId,
  setProjectId,
  onClear,
}: {
  menuRef: React.RefObject<HTMLDivElement | null>
  open: boolean
  setOpen: (v: boolean) => void
  projects: { id: ID; name: string }[]
  projectId: ID | null
  setProjectId: (id: ID | null) => void
  onClear?: () => void
}) {
  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Options"
        title="Ask about a project"
        className="flex size-8 items-center justify-center rounded-lg text-ink hover:bg-surface"
      >
        <Plus className="size-5" />
      </button>
      {open && (
        <div role="menu" className="animate-pop-in absolute bottom-full left-0 z-20 mb-2 w-64 rounded-xl border border-line bg-white p-1.5 shadow-pop">
          <p className="px-3 pt-1.5 pb-1 text-[11px] font-medium text-body">Ask about</p>
          <div className="scrollbar-thin max-h-60 overflow-y-auto">
            {[{ id: null as ID | null, name: 'The whole workspace' }, ...projects].map((p) => (
              <button
                key={p.id ?? 'all'}
                role="menuitemradio"
                aria-checked={projectId === p.id}
                onClick={() => {
                  setProjectId(p.id)
                  setOpen(false)
                }}
                className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-surface', projectId === p.id ? 'font-medium text-primary' : 'text-ink')}
              >
                <FolderKanban className="size-4 shrink-0 text-body" />
                <span className="truncate">{p.name}</span>
              </button>
            ))}
          </div>
          {onClear && (
            <button
              role="menuitem"
              onClick={() => {
                onClear()
                setOpen(false)
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-line px-3 py-2 text-left text-[13px] text-danger hover:bg-danger-soft"
            >
              <Trash2 className="size-4" /> Clear conversation
            </button>
          )}
        </div>
      )}
    </div>
  )
}
