import { useQuery } from '@tanstack/react-query'
import { Download, File as FileIcon, FileArchive, FileImage, FileSpreadsheet, FileText, FileVideo, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/Modal'
import { EmptyState, Pagination, QueryState } from '@/components/ui/Misc'
import { useAuth, useCanManage } from '@/context/AuthContext'
import { getErrorMessage } from '@/lib/api'
import { useMut } from '@/lib/hooks'
import { filesApi } from '@/lib/services'
import { cn, timeAgo } from '@/lib/utils'
import type { FileItem, ID } from '@/types'

const PER_PAGE = 12

function fileKind(f: FileItem): { icon: LucideIcon; tint: string; label: string } {
  const mime = f.mime_type ?? ''
  const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
  if (mime.includes('pdf') || ext === 'pdf') return { icon: FileText, tint: 'text-danger', label: 'PDF' }
  if (mime.startsWith('image/')) return { icon: FileImage, tint: 'text-violet', label: 'Image' }
  if (mime.startsWith('video/')) return { icon: FileVideo, tint: 'text-primary', label: 'Video' }
  if (/sheet|excel|csv/.test(mime) || ['xls', 'xlsx', 'csv'].includes(ext)) return { icon: FileSpreadsheet, tint: 'text-success', label: 'Spreadsheet' }
  if (/zip|rar|7z|tar|gzip/.test(mime) || ['zip', 'rar', '7z'].includes(ext)) return { icon: FileArchive, tint: 'text-warning', label: 'Archive' }
  if (/word|document|text/.test(mime) || ['doc', 'docx', 'txt', 'md'].includes(ext)) return { icon: FileText, tint: 'text-primary', label: 'Document' }
  return { icon: FileIcon, tint: 'text-body', label: 'File' }
}

const uploaderName = (f: FileItem) =>
  f.uploader?.name ?? (typeof f.uploaded_by === 'string' ? f.uploaded_by : f.uploaded_by?.name) ?? 'Unknown'

export function FileCard({ file, onDownload, downloading, onDelete }: { file: FileItem; onDownload: () => void; downloading: boolean; onDelete?: () => void }) {
  const { icon: Icon, tint, label } = fileKind(file)
  return (
    <article className="group flex items-center gap-3 rounded-xl border border-ink/15 bg-white px-4 py-3.5 transition-shadow hover:shadow-card">
      <Icon className={cn('size-8 shrink-0', tint)} strokeWidth={1.6} aria-label={label} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-ink" title={file.name}>
          {file.name}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-ink">By {uploaderName(file)}</p>
        <p className="mt-0.5 text-[11px] text-body">
          {file.file_size_formatted ?? '—'} • {timeAgo(file.created_at)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {onDelete && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Delete ${file.name}`}
            onClick={onDelete}
            className="opacity-0 transition-opacity group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
          >
            <Trash2 className="size-4" />
          </Button>
        )}
        <Button variant="ghost" size="icon" aria-label={`Download ${file.name}`} loading={downloading} onClick={onDownload} className="text-ink">
          {!downloading && <Download className="size-[18px]" />}
        </Button>
      </div>
    </article>
  )
}

/** A project's files: the latest uploads up top, then everything with upload and download. */
export function ProjectFiles({ projectId }: { projectId: ID }) {
  const { user } = useAuth()
  const canManage = useCanManage()
  const [page, setPage] = useState(1)
  const [dragging, setDragging] = useState(false)
  const [downloading, setDownloading] = useState<ID | null>(null)
  const [toDelete, setToDelete] = useState<FileItem | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // The API lists newest first, so the first page of three is the recent strip.
  const recent = useQuery({ queryKey: ['files', 'project', projectId, 'recent'], queryFn: () => filesApi.list({ project_id: projectId, per_page: 3 }) })
  const all = useQuery({
    queryKey: ['files', 'project', projectId, page],
    queryFn: () => filesApi.list({ project_id: projectId, page, per_page: PER_PAGE }),
    placeholderData: (prev) => prev,
  })

  const invalidate = [['files'], ['project', projectId], ['dashboard']]
  const upload = useMut(
    async (files: File[]) => {
      // Sequential so one oversized file doesn't abort the others silently.
      for (const file of files) await filesApi.upload(file, { project_id: projectId })
      return files.length
    },
    { invalidate, success: (n) => (n === 1 ? 'File uploaded' : `${n} files uploaded`), onSuccess: () => setPage(1) },
  )
  const remove = useMut((id: ID) => filesApi.remove(id), { invalidate, success: 'File deleted', onSuccess: () => setToDelete(null) })

  const pick = (list: FileList | null) => {
    if (list?.length) upload.mutate([...list])
    if (inputRef.current) inputRef.current.value = ''
  }
  const download = async (file: FileItem) => {
    setDownloading(file.id)
    try {
      await filesApi.download(file)
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't download the file."))
    } finally {
      setDownloading(null)
    }
  }
  const canDelete = (f: FileItem) => canManage || (!!user && (f.uploaded_by_id ?? f.uploader?.id) === user.id)
  const card = (f: FileItem) => (
    <FileCard key={f.id} file={f} downloading={downloading === f.id} onDownload={() => download(f)} onDelete={canDelete(f) ? () => setToDelete(f) : undefined} />
  )
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files)
  }

  return (
    <div className="space-y-8">
      {!!recent.data?.items.length && (
        <section aria-labelledby="recent-files">
          <h2 id="recent-files" className="mb-4 text-xl font-medium text-ink">
            Recent Files
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{recent.data.items.slice(0, 3).map(card)}</div>
        </section>
      )}

      <section
        aria-labelledby="all-files"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
        onDrop={onDrop}
        className={cn('-m-2 rounded-2xl p-2 transition-colors', dragging && 'bg-primary-soft/60 ring-2 ring-primary/30 ring-dashed')}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="all-files" className="text-xl font-medium text-ink">
            All Files
          </h2>
          <Button onClick={() => inputRef.current?.click()} loading={upload.isPending} className="rounded-full">
            {upload.isPending ? 'Uploading…' : 'Upload File'} {!upload.isPending && <Plus className="size-4" />}
          </Button>
          <input ref={inputRef} type="file" multiple hidden onChange={(e) => pick(e.target.files)} />
        </div>
        <QueryState
          query={all}
          isEmpty={(d) => d.items.length === 0}
          empty={
            <div className="rounded-xl border border-dashed border-line bg-white">
              <EmptyState icon={FileIcon} title="No files yet" message="Upload a file or drop it here to share it with the project." />
            </div>
          }
        >
          {({ items, meta }) => (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map(card)}</div>
              {meta && meta.last_page > 1 && (
                <div className="mt-4 rounded-xl border border-line bg-white">
                  <Pagination meta={meta} onPage={setPage} />
                </div>
              )}
            </>
          )}
        </QueryState>
      </section>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        loading={remove.isPending}
        title="Delete file?"
        message={`“${toDelete?.name}” will be removed for everyone. This can't be undone.`}
      />
    </div>
  )
}
