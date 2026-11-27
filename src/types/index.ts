export type ID = number

export const TASK_STATUSES = ['Pending', 'In Progress', 'In Review', 'Completed'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const
export type Priority = (typeof PRIORITIES)[number]

export const PROJECT_STATUSES = ['Pending', 'In Progress', 'On Hold', 'Completed', 'Cancelled'] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export const MEETING_STATUSES = ['Scheduled', 'Completed', 'Cancelled'] as const
export type MeetingStatus = (typeof MEETING_STATUSES)[number]

export const USER_ROLES = ['Administrator', 'Project Manager', 'Team Member'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const AVAILABILITY = ['available', 'busy', 'away', 'offline'] as const
export type Availability = (typeof AVAILABILITY)[number]

export const ACTIVITY_CATEGORIES = ['auth', 'project', 'task', 'file', 'chat', 'meeting', 'ai'] as const
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number]

export interface Ref {
  id: ID
  name: string
}

export interface PersonRef extends Ref {
  email?: string
  avatar_url?: string | null
  job_title?: string | null
}

export interface User extends PersonRef {
  email: string
  about?: string | null
  years_of_experience?: number
  phone?: string | null
  status?: string
  available_status?: Availability
  current_project_id?: ID | null
  current_project?: Ref | null
  roles?: unknown[]
  permissions?: unknown[]
  google_linked?: boolean
  created_at?: string | null
  updated_at?: string | null
}

export interface AuthPayload {
  user: User
  token: string
  token_type: string
}

export interface Meta {
  current_page: number
  last_page: number
  per_page: number
  total: number
  unread_count?: number
}

export interface Paged<T> {
  items: T[]
  meta: Meta | null
}

export interface Project {
  id: ID
  name: string
  description?: string | null
  start_date?: string
  deadline?: string
  priority?: Priority
  status?: ProjectStatus
  progress_percentage?: number
  created_by?: ID
  creator?: PersonRef
  teams?: Team[]
  teams_count?: number
  files_count?: number
  tasks_count?: number
  completed_tasks_count?: number
  created_at?: string | null
}

export interface ProjectOverview extends Project {
  due_date_indicator?: {
    start_date: string
    deadline: string
    total_days: number
    days_remaining: number
    is_overdue: boolean
  }
  tasks_statistics?: {
    total: number
    pending: number
    in_progress: number
    in_review: number
    completed: number
    completion_rate: number
  }
  counts?: { files: number; meetings: number; messages: number; teams: number; direct_members: number }
  direct_members?: (PersonRef & { role?: string })[]
}

export interface ProjectTeamProgress extends Ref {
  completion_percentage: number | string
  total_tasks: number | string
  completed_tasks: number | string
  members?: unknown
}

export interface Task {
  id: ID
  name: string
  description?: string | null
  priority?: Priority
  status: TaskStatus
  due_date?: string | null
  completed_at?: string | null
  hours_spent?: number
  project_id?: ID
  team_id?: ID | null
  assigned_to?: ID | null
  project?: Ref | null
  team?: Ref | null
  assignee?: PersonRef | null
  creator?: PersonRef | null
  attachments_count?: number | string
  created_at?: string | null
}

export interface TeamMember extends PersonRef {
  role_in_team?: string
  is_leader?: boolean
  joined_at?: string | null
}

export interface Team {
  id: ID
  name: string
  description?: string | null
  created_by?: ID
  creator?: PersonRef
  members_count?: number | string
  active_projects_count?: number | string
  projects_count?: number
  members?: TeamMember[]
  created_at?: string | null
}

export interface MeetingSummary {
  id: ID
  meeting_id: ID
  summary: string
  decisions_made?: unknown[]
  action_items?: unknown[]
  assigned_tasks?: unknown[]
  risks?: unknown[]
  next_steps?: unknown[]
  generated_by_ai?: boolean
  updated_at?: string | null
}

export interface Meeting {
  id: ID
  title: string
  description?: string | null
  meeting_date?: string
  date?: string
  start_time?: string
  end_time?: string
  meeting_link?: string
  status?: MeetingStatus
  project_id?: ID
  created_by?: ID
  project?: Ref | null
  creator?: PersonRef | null
  participants_count?: number | string
  participants?: (PersonRef & { attended?: boolean | null; pivot?: { attended?: boolean | null } })[] | null
  summary?: MeetingSummary | null
}

export interface MeetingNote {
  id: ID
  meeting_id: ID
  content: string
  created_at?: string | null
  updated_at?: string | null
}

export interface MeetingComment {
  id: ID
  meeting_id: ID
  parent_id?: ID | null
  body: string
  is_edited?: boolean
  author?: PersonRef
  can_edit?: boolean
  can_delete?: boolean
  replies?: MeetingComment[]
  created_at?: string | null
}

export interface FileItem {
  id: ID
  name: string
  file_size?: number
  file_size_formatted?: string
  mime_type?: string | null
  url?: string
  download_url?: string
  project_id?: ID | null
  task_id?: ID | null
  uploaded_by?: string | PersonRef
  uploaded_by_id?: ID
  project?: Ref | null
  task?: Ref | null
  uploader?: PersonRef | null
  created_at?: string | null
}

export interface Message {
  id: ID
  project_id: ID
  message: string
  is_edited?: boolean
  sender?: PersonRef
  parent?: { id: ID; message: string; sender_name: string } | null
  attachment?: { id: ID; name: string; mime_type?: string | null; file_size?: number; url: string } | null
  is_read_by_me?: boolean
  created_at?: string | null
}

export interface Activity {
  id: ID
  category: ActivityCategory
  action: string
  description?: string | null
  user?: PersonRef
  created_at: string
}

export interface AppNotification {
  id: string
  type?: unknown
  title?: unknown
  message?: unknown
  is_read: boolean
  created_at?: string | null
}

export interface Dashboard {
  overview?: unknown
  project_overview?: unknown
  active_projects?: { items: { id: ID; name: string; progress: number; tasks_total?: number | null; tasks_completed?: number | null }[] }
  tasks?: { items: (Task & { status_label?: TaskStatus })[] }
  teams?: { items: Team[] }
  upcoming_meetings?: { items: Meeting[] }
  recent_files?: { items: FileItem[] }
  recent_activity?: { items: Activity[] }
}

export interface Profile {
  user: User
  stats?: { completed_tasks: number; total_tasks: number; hours_worked: number }
  recent_activities?: Activity[]
  teams?: Team[]
  projects?: Project[]
}

export interface AiAnswer {
  query: string
  answer: string
  suggested_actions?: unknown[]
  context_summary?: Record<string, number>
}

export interface UserReport {
  user: PersonRef & { years_of_experience?: number; roles?: unknown[] }
  tasks?: {
    total_assigned: number
    completed: number
    in_progress: number
    pending: number
    overdue: number
    completion_rate: number
    on_time_rate: number
  }
  meetings?: { total_invited: number; attended: number; attendance_rate: number }
  files?: { uploaded_count: number; total_size_bytes: number; formatted_size: string }
  productivity?: { score: number; performance_level: string }
  chart?: unknown
}

export type AiSettingValue = string | number | boolean | string[] | null

export interface AiSetting {
  id: ID
  key: string
  value: AiSettingValue
  type: 'string' | 'integer' | 'boolean' | 'json'
  description?: string | null
  updated_by?: Ref | null
  updated_at?: string | null
}

export interface AuditLog {
  id: ID
  category: string
  action: string
  description?: string | null
  ip_address?: string | null
  user?: PersonRef | null
  payload?: Record<string, unknown> | null
  created_at: string
}
