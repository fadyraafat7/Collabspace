import { api, http } from '@/lib/api'
import type {
  Activity,
  AiAnswer,
  AiSetting,
  AiSettingValue,
  AuditLog,
  AppNotification,
  AuthPayload,
  Dashboard,
  FileItem,
  ID,
  Meeting,
  MeetingComment,
  MeetingNote,
  MeetingSummary,
  Message,
  Profile,
  Project,
  ProjectOverview,
  ProjectTeamProgress,
  Task,
  TaskStatus,
  Team,
  User,
  UserReport,
} from '@/types'

type Params = Record<string, unknown>
type Body = Record<string, unknown>

export const authApi = {
  login: (body: { email: string; password: string; remember?: boolean }) =>
    http.post<AuthPayload>('/auth/login', body),
  register: (body: { name: string; email: string; password: string; password_confirmation: string }) =>
    http.post<AuthPayload>('/auth/register', body),
  forgotPassword: (email: string) =>
    http.post<{ expires_in_minutes: number }>('/auth/forgot-password', { email }),
  verifyOtp: (email: string, otp: string) => http.post<null>('/auth/verify-reset-otp', { email, otp }),
  resetPassword: (body: { email: string; otp: string; password: string; password_confirmation: string }) =>
    http.post<null>('/auth/reset-password', body),
  logout: () => http.post<null>('/auth/logout'),
  me: () => http.get<Profile>('/auth/me'),
  socialRedirect: (provider: string) =>
    http.get<{ authorization_url: string }>(`/auth/social/${provider}/redirect`),
  // POST + multipart so the avatar file can be sent (PHP ignores files on PUT).
  updateProfile: (form: FormData) => http.post<User>('/auth/profile', form),
  removeAvatar: () => api.delete('/auth/profile/avatar').then((r) => r.data.data as User),
  changePassword: (body: { current_password: string; password: string; password_confirmation: string }) =>
    http.put<null>('/auth/password', body),
  /** Tasks assigned to the signed-in user. */
  myTasks: (params?: Params) => http.list<Task>('/auth/profile/tasks', params),
  /** Files the signed-in user uploaded. */
  myFiles: (params?: Params) => http.list<FileItem>('/auth/profile/files', params),
}

export const dashboardApi = {
  get: (params?: Params) => http.get<Dashboard>('/dashboard', params),
}

export const projectsApi = {
  list: (params?: Params) => http.list<Project>('/projects', params),
  get: (id: ID) => http.get<ProjectOverview>(`/projects/${id}`),
  chart: (id: ID, params?: Params) => http.get<unknown>(`/projects/${id}/overview`, params),
  create: (body: Body) => http.post<Project>('/projects', body),
  update: (id: ID, body: Body) => http.put<Project>(`/projects/${id}`, body),
  remove: (id: ID) => http.del(`/projects/${id}`),
  teams: (id: ID) => http.list<ProjectTeamProgress>(`/projects/${id}/teams`),
  assignTeams: (id: ID, team_ids: ID[]) => http.post(`/projects/${id}/teams`, { team_ids }),
  removeTeam: (id: ID, teamId: ID) => http.del(`/projects/${id}/teams/${teamId}`),
  kanban: (id: ID) => http.get<unknown>(`/projects/${id}/tasks/kanban`),
  messages: (id: ID, params?: Params) => http.list<Message>(`/projects/${id}/messages`, params),
  sendMessage: (id: ID, body: Body) => http.post<Message>(`/projects/${id}/messages`, body),
  markRead: (id: ID) => http.post(`/projects/${id}/messages/mark-read`),
  unreadCount: (id: ID) => http.get<{ project_id: ID; unread_count: number }>(`/projects/${id}/messages/unread-count`),
}

export const messagesApi = {
  update: (id: ID, message: string) => http.patch<Message>(`/messages/${id}`, { message }),
  remove: (id: ID) => http.del(`/messages/${id}`),
}

export const tasksApi = {
  list: (params?: Params) => http.list<Task>('/tasks', params),
  create: (body: Body) => http.post<Task>('/tasks', body),
  update: (id: ID, body: Body) => http.put<Task>(`/tasks/${id}`, body),
  setStatus: (id: ID, status: TaskStatus) => http.patch<Task>(`/tasks/${id}/status`, { status }),
  assign: (id: ID, body: { assigned_to: ID | null; team_id?: ID | null }) => http.patch<Task>(`/tasks/${id}/assign`, body),
  remove: (id: ID) => http.del(`/tasks/${id}`),
}

export const teamsApi = {
  list: (params?: Params) => http.list<Team>('/teams', params),
  get: (id: ID) => http.get<Team>(`/teams/${id}`),
  create: (body: Body) => http.post<Team>('/teams', body),
  update: (id: ID, body: Body) => http.put<Team>(`/teams/${id}`, body),
  remove: (id: ID) => http.del(`/teams/${id}`),
  addMembers: (id: ID, members: { user_id: ID; role_in_team?: string }[]) =>
    http.post<Team>(`/teams/${id}/members`, { members }),
  removeMember: (id: ID, userId: ID) => http.del(`/teams/${id}/members/${userId}`),
  roles: () => http.get<{ roles: unknown[]; default: string }>('/team-roles'),
}

export const meetingsApi = {
  list: (params?: Params) => http.list<Meeting>('/meetings', params),
  get: (id: ID) => http.get<Meeting>(`/meetings/${id}`),
  create: (body: Body) => http.post<Meeting>('/meetings', body),
  update: (id: ID, body: Body) => http.put<Meeting>(`/meetings/${id}`, body),
  remove: (id: ID) => http.del(`/meetings/${id}`),
  attendance: (id: ID, attendance: { user_id: ID; attended: boolean }[]) =>
    http.patch<Meeting>(`/meetings/${id}/attendance`, { attendance }),
  notes: (id: ID) => http.list<MeetingNote>(`/meetings/${id}/notes`),
  addNote: (id: ID, content: string) => http.post<MeetingNote>(`/meetings/${id}/notes`, { content }),
  updateNote: (id: ID, noteId: ID, content: string) =>
    http.put<MeetingNote>(`/meetings/${id}/notes/${noteId}`, { content }),
  removeNote: (id: ID, noteId: ID) => http.del(`/meetings/${id}/notes/${noteId}`),
  comments: (id: ID) => http.list<MeetingComment>(`/meetings/${id}/comments`),
  addComment: (id: ID, body: string, parent_id?: ID) =>
    http.post<MeetingComment>(`/meetings/${id}/comments`, { body, parent_id }),
  updateComment: (id: ID, commentId: ID, body: string) =>
    http.put<MeetingComment>(`/meetings/${id}/comments/${commentId}`, { body }),
  removeComment: (id: ID, commentId: ID) => http.del(`/meetings/${id}/comments/${commentId}`),
  summary: (id: ID) => http.get<MeetingSummary>(`/meetings/${id}/summary`),
  generateSummary: (id: ID, transcript?: string) =>
    http.post<MeetingSummary>(`/meetings/${id}/summary/generate`, { transcript: transcript || null }),
  createTasks: (id: ID) =>
    http.post<{ tasks_count: number }>(`/meetings/${id}/summary/create-tasks`, {}),
}

export const filesApi = {
  list: (params?: Params) => http.list<FileItem>('/files', params),
  upload: (file: File, extra?: { project_id?: ID; task_id?: ID }) => {
    const form = new FormData()
    form.append('file', file)
    if (extra?.project_id) form.append('project_id', String(extra.project_id))
    if (extra?.task_id) form.append('task_id', String(extra.task_id))
    return http.post<FileItem>('/files', form)
  },
  remove: (id: ID) => http.del(`/files/${id}`),
  /** Downloads need the bearer token, so fetch as a blob and hand it to the browser. */
  async download(file: Pick<FileItem, 'id' | 'name'>) {
    const res = await api.get(`/files/${file.id}/download`, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data as Blob)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  },
}

export const usersApi = {
  list: (params?: Params) => http.list<User>('/users', params),
  create: (body: Body) => http.post<User>('/users', body),
  update: (id: ID, body: Body) => http.put<User>(`/users/${id}`, body),
  remove: (id: ID) => http.del(`/users/${id}`),
}

export const notificationsApi = {
  list: (params?: Params) => http.list<AppNotification>('/notifications', params),
  unreadCount: () => http.get<{ unread_count: number }>('/notifications/unread-count'),
  markRead: (id: string) => http.patch(`/notifications/${id}/read`),
  markAllRead: () => http.post('/notifications/mark-all-read'),
  remove: (id: string) => http.del(`/notifications/${id}`),
}

/**
 * Reports take a period: `{ period: 'year', year }`, `{ period: '6_months' }` or
 * `{ period: 'custom', from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }`. Omitted = this year.
 */
export const reportsApi = {
  projects: (params?: Params) => http.get<Record<string, unknown>>('/reports/projects', params),
  tasks: (params?: Params) => http.get<Record<string, unknown>>('/reports/tasks', params),
  teams: (params?: Params) => http.get<Record<string, unknown>>('/reports/teams', params),
  /** Productivity report for one user; without an id, for the signed-in user. */
  user: (id?: ID, params?: Params) => http.get<UserReport>(id ? `/reports/users/${id}` : '/reports/users', params),
}

export const adminApi = {
  aiSettings: () => http.get<AiSetting[]>('/ai/settings'),
  updateAiSettings: (settings: { key: string; value: AiSettingValue }[]) =>
    http.put<AiSetting[]>('/ai/settings', { settings }),
  auditLogs: (params?: Params) => http.list<AuditLog>('/audit-logs', params),
}

export const miscApi = {
  activities: (params?: Params) => http.list<Activity>('/activities', params),
  search: (q: string) => http.get<{ query: string; total: number; results: unknown }>('/search', { q }),
  askAi: (query: string, project_id?: ID | null) => http.post<AiAnswer>('/ai/ask', { query, project_id }),
}
