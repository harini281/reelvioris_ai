import { request } from "./client";
import type {
  Health, LegalDocument, LegalKind, LoginInput, PendingAcceptance, MeResponse, MessageResponse, RegisterInput, ResetInput, User,
} from "@/types/api";
import type { AiScriptResponse, AiStatus, Project, RenderJob, StoredProject } from "@/types/project";

export const system = {
  health: () => request<Health>("/api/v1/health", { timeoutMs: 4000 }),
};

export const auth = {
  me: () => request<MeResponse>("/api/v1/auth/me"),
  register: (body: RegisterInput) => request<MessageResponse>("/api/v1/auth/register", { method: "POST", body }),
  login: (body: LoginInput) => request<{ user: User }>("/api/v1/auth/login", { method: "POST", body }),
  logout: () => request<MessageResponse>("/api/v1/auth/logout", { method: "POST" }),
  verifyEmail: (token: string) => request<MessageResponse>("/api/v1/auth/verify-email", { method: "POST", body: { token } }),
  resendVerification: () => request<MessageResponse>("/api/v1/auth/resend-verification", { method: "POST" }),
  forgotPassword: (email: string) => request<MessageResponse>("/api/v1/auth/forgot-password", { method: "POST", body: { email } }),
  resetPassword: (body: ResetInput) => request<MessageResponse>("/api/v1/auth/reset-password", { method: "POST", body }),
};

export const legal = {
  get: (kind: LegalKind) => request<LegalDocument>(`/api/v1/legal/${kind}`),
  accept: (kind: LegalKind, version: string) =>
    request<{ needs_acceptance: PendingAcceptance[] }>("/api/v1/legal/accept", { method: "POST", body: { kind, version } }),
};

export const projects = {
  list: () => request<StoredProject[]>("/api/v1/projects"),
  save: (p: Project, rev: number) =>
    request<{ id: string; rev: number; updated_at: string }>(`/api/v1/projects/${encodeURIComponent(p.id)}`, { method: "PUT", body: { data: p, rev } }),
  remove: (id: string) => request<{ deleted: boolean }>(`/api/v1/projects/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const renders = {
  start: (projectId: string) => request<RenderJob>(`/api/v1/projects/${encodeURIComponent(projectId)}/render`, { method: "POST" }),
  list: (projectId: string) => request<RenderJob[]>(`/api/v1/projects/${encodeURIComponent(projectId)}/renders`),
  get: (jobId: string) => request<RenderJob>(`/api/v1/render-jobs/${encodeURIComponent(jobId)}`),
  cancel: (jobId: string) => request<RenderJob>(`/api/v1/render-jobs/${encodeURIComponent(jobId)}/cancel`, { method: "POST" }),
};

export const ai = {
  status: () => request<AiStatus>("/api/v1/ai/status"),
  script: (body: { prompt: string; language: string; duration: number }, signal?: AbortSignal) =>
    request<AiScriptResponse>("/api/v1/ai/script", { method: "POST", body, timeoutMs: 120_000, signal }),
};
