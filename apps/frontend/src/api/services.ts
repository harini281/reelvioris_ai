import { request } from "./client";
import type {
  Health, LegalDocument, LegalKind, LoginInput, PendingAcceptance, MeResponse, MessageResponse, ProjectRecord, RegisterInput, ResetInput, User,
} from "@/types/api";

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
  list: () => request<ProjectRecord[]>("/api/v1/projects"),
};
