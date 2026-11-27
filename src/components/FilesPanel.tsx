import { useQuery } from '@tanstack/react-query'
import { Download, File as FileIcon, FileImage, FileText, Trash2, Upload } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/Modal'
import { FilterSelect } from '@/components/ui/Form'
import { Card, EmptyState, Pagination, QueryState, SearchInput, Table } from '@/components/ui/Misc'
import { getErrorMessage } from '@/lib/api'
import { useDebounced, useMut } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'
import { authApi, filesApi } from '@/lib/services'
import { cn, timeAgo } from '@/lib/utils'
import type { FileItem, ID } from '@/types'

function iconFor(mime?: string | null) {
  if (mime?.startsWith('image/')) return FileImage
  if (mime?.includes('pdf') || mime?.startsWith('text/') || mime?.includes('document')) return FileText
  return FileIcon
}

const uploaderName = (f: FileItem) =>
  f.uploader?.name ?? (typeof f.uploaded_by === 'string' ? f.uploaded_by : f.uploaded_by?.name) ?? '—'

/**
 * File list with upload, download and delete. Scoped to a project when `projectId` is set;
 * `mine` lists only the signed-in user's uploads (no upload box).
 */
export function FilesPanel({ projectId, mine }: { projectId?: ID; mine?: boolean }) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [dragging, setDragging] = useState(false)
  const [toDelete, setToDelete] = useState<FileItem | null>(null)
  const [downloading, setDownloading] = useState<ID | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const q = useDebounced(search)
  // The API requires every upload to belong to a project.
  const [target, setTarget] = useState('')
  const projects = useProjectOptions(!projectId && !mine)
  const uploadTo = projectId ?? (target ? Number(target) : undefined)

  const params = { project_id: projectId, search: q, page }
  const query = useQuery({
    queryKey: ['files', mine ? 'mine' : 'all', params],
    queryFn: () => (mine ? authApi.myFiles(params) : filesApi.list(params)),
  })

  const upload = useMut(
    async (files: File[]) => {
      // Sequential so one oversized file doesn't abort the others silently.
      for (const file of files) await filesApi.upload(file, { project_id: uploadTo })
      return files.length
    },
    { invalidate: [['files'], ['dashboard'], ['project']], success: (n) => (n === 1 ? 'File uploaded' : `${n} files uploaded`) },
  )
  const remove = useMut((id: ID) => filesApi.remove(id), {
    invalidate: [['files'], ['dashboard'], ['project']],
    success: 'File deleted',
    onSuccess: () => setToDelete(null),
  })

  const pick = (list: FileList | null) => {
    if (list?.length && !uploadTo) toast.error('Choose a project for these files first.')
    else if (list?.length) upload.mutate([...list])
    if (inputRef.current) inputRef.current.value = ''
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files)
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

  return (
    <div className="space-y-4">
      {!mine && (
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-2 rounded-[14px] border border-dashed px-6 py-7 text-center transition-colors',
          dragging ? 'border-primary bg-primary-soft/60' : 'border-muted/60 bg-white',
        )}
      >
        <Upload className="size-5 text-primary" aria-hidden />
        <p className="text-sm text-ink">
          Drag files here or{' '}
          <button onClick={() => (uploadTo ? inputRef.current?.click() : toast.error('Choose a project for these files first.'))} className="font-semibold text-primary hover:underline">
            browse
          </button>
        </p>
        <p className="text-xs text-body">{upload.isPending ? 'Uploading…' : projectId ? 'Files are attached to this project.' : 'Share documents, designs and assets with your team.'}</p>
        {!projectId && (
          <FilterSelect aria-label="Project to upload to" value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 max-w-full">
            <option value="">{projects.data?.length === 0 ? 'No projects available' : 'Upload to project…'}</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </FilterSelect>
        )}
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => pick(e.target.files)} />
      </div>
      )}

      <Card>
        <div className="flex items-center justify-between gap-3 px-5 py-3.5">
          <SearchInput
            aria-label="Search files"
            placeholder="Search files…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="w-full max-w-xs"
          />
        </div>
        <QueryState
          query={query}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState icon={FileIcon} title={q ? 'No files match your search' : 'No files yet'} message={q ? undefined : mine ? 'Files you upload to projects and tasks will show up here.' : 'Upload the first file to get started.'} />}
        >
          {({ items, meta }) => (
            <>
              <Table head={['Name', ...(projectId ? [] : ['Project']), 'Size', 'Uploaded by', 'Added', '']}>
                {items.map((f) => {
                  const Icon = iconFor(f.mime_type)
                  return (
                    <tr key={f.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                            <Icon className="size-4" />
                          </span>
                          <span className="max-w-64 truncate font-medium text-ink">{f.name}</span>
                        </div>
                      </td>
                      {!projectId && <td className="text-body">{f.project?.name ?? '—'}</td>}
                      <td className="whitespace-nowrap text-body">{f.file_size_formatted ?? '—'}</td>
                      <td className="text-body">{uploaderName(f)}</td>
                      <td className="whitespace-nowrap text-body">{timeAgo(f.created_at)}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" aria-label={`Download ${f.name}`} loading={downloading === f.id} onClick={() => download(f)}>
                            {downloading !== f.id && <Download className="size-4" />}
                          </Button>
                          <Button variant="ghost" size="icon" aria-label={`Delete ${f.name}`} onClick={() => setToDelete(f)} className="hover:text-danger">
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </Table>
              <Pagination meta={meta} onPage={setPage} />
            </>
          )}
        </QueryState>
      </Card>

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
