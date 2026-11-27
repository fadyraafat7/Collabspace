import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { AdminPage } from '@/pages/AdminPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ForgotPasswordPage, ResetPasswordPage, VerifyCodePage } from '@/pages/auth/PasswordResetPages'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { SocialCallbackPage } from '@/pages/auth/SocialCallbackPage'
import { ChatsPage } from '@/pages/ChatsPage'
import { MeetingDetailsPage } from '@/pages/meetings/MeetingDetailsPage'
import { MeetingsPage } from '@/pages/meetings/MeetingsPage'
import { AssistantPage } from '@/pages/AssistantPage'
import { ActivityPage, FilesPage, NotFoundPage, NotificationsPage, SearchPage } from '@/pages/MiscPages'
import { ProfilePage } from '@/pages/ProfilePage'
import { ProjectsPage } from '@/pages/projects/ProjectsPage'
import { TasksPage } from '@/pages/TasksPage'
import { TeamDetailsPage, TeamsPage } from '@/pages/TeamsPages'
import { UsersPage } from '@/pages/UsersPage'

// Routes that pull in the charting library are split out of the main bundle.
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const ReportsPage = lazy(() => import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const ProjectDetailsPage = lazy(() =>
  import('@/pages/projects/ProjectDetailsPage').then((m) => ({ default: m.ProjectDetailsPage })),
)

export default function App() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/verify-code" element={<VerifyCodePage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>
      <Route path="/auth/callback" element={<SocialCallbackPage />} />

      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:id" element={<ProjectDetailsPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/chats" element={<ChatsPage />} />
        <Route path="/teams" element={<TeamsPage />} />
        <Route path="/teams/:id" element={<TeamDetailsPage />} />
        <Route path="/meetings" element={<MeetingsPage />} />
        <Route path="/meetings/:id" element={<MeetingDetailsPage />} />
        <Route path="/files" element={<FilesPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/assistant" element={<AssistantPage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
