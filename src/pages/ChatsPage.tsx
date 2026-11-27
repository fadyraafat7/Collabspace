import { MessagesSquare } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Card, EmptyState, PageHeader, QueryState } from '@/components/ui/Misc'
import { useDocumentTitle } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'
import { cn } from '@/lib/utils'
import { ProjectChat } from '@/pages/projects/ProjectChat'

/** Every project has one channel; pick a project on the left to open its chat. */
export function ChatsPage() {
  useDocumentTitle('Chats')
  const projects = useProjectOptions()
  const [params, setParams] = useSearchParams()

  return (
    <>
      <PageHeader title="Chats" subtitle="Talk with your team, one channel per project." />
      <QueryState
        query={projects}
        isEmpty={(items) => items.length === 0}
        empty={
          <Card>
            <EmptyState icon={MessagesSquare} title="No chats yet" message="A channel opens for every project you belong to." />
          </Card>
        }
      >
        {(items) => {
          const selected = items.find((p) => String(p.id) === params.get('project')) ?? items[0]
          return (
            <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
              <Card className="scrollbar-thin flex gap-1 overflow-x-auto p-2 lg:max-h-[640px] lg:flex-col lg:overflow-y-auto">
                {items.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setParams({ project: String(p.id) }, { replace: true })}
                    aria-current={p.id === selected.id}
                    className={cn(
                      'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm',
                      p.id === selected.id ? 'bg-primary-soft font-medium text-primary' : 'text-ink hover:bg-surface',
                    )}
                  >
                    <MessagesSquare className="size-4 shrink-0" aria-hidden />
                    <span className="max-w-48 truncate">{p.name}</span>
                  </button>
                ))}
              </Card>
              <ProjectChat key={selected.id} projectId={selected.id} />
            </div>
          )
        }}
      </QueryState>
    </>
  )
}
