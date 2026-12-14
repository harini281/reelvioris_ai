/** Shapes returned by the FastAPI backend. Keep in step with apps/api/app/routers. */
export type LegalKind = "terms" | "privacy";

export interface PendingAcceptance {
  kind: LegalKind;
  version: string;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  email_verified: boolean;
  created_at: string;
  /** Documents whose current required version this user has not accepted yet. */
  needs_acceptance: PendingAcceptance[];
}

export interface Features {
  youtube: boolean;
  ai: boolean;
  email: boolean;
  database: string;
}

export interface MeResponse {
  user: User | null;
  legal: Record<LegalKind, string>;
  features: Features;
}

export interface MessageResponse {
  message: string;
}

export interface LegalDocument {
  kind: LegalKind;
  version: string;
  markdown: string;
}

export interface RegisterInput {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
  accept_terms: boolean;
  terms_version: string;
  ack_privacy: boolean;
  privacy_version: string;
  marketing: boolean;
}

export interface LoginInput {
  email: string;
  password: string;
  remember: boolean;
}

export interface ResetInput {
  token: string;
  password: string;
  confirm_password: string;
}

export type { StoredProject as ProjectRecord } from "./project";

export interface Health {
  service: string;
  ok: boolean;
}
