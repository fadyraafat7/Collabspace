import { useQuery } from '@tanstack/react-query'
import { projectsApi, teamsApi, usersApi } from '@/lib/services'

// Lookup lists for selects. Cached for a few minutes; they change rarely.
const opts = { staleTime: 5 * 60_000 }

export const useProjectOptions = (enabled = true) =>
  useQuery({ queryKey: ['options', 'projects'], queryFn: () => projectsApi.list({ per_page: 100 }).then((r) => r.items), enabled, ...opts })

export const useTeamOptions = (enabled = true) =>
  useQuery({ queryKey: ['options', 'teams'], queryFn: () => teamsApi.list({ per_page: 100 }).then((r) => r.items), enabled, ...opts })

export const useUserOptions = (enabled = true) =>
  useQuery({ queryKey: ['options', 'users'], queryFn: () => usersApi.list({ per_page: 100 }).then((r) => r.items), enabled, ...opts })
