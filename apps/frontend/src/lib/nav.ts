import { BarChart3, Clapperboard, Film, FolderOpen, LayoutDashboard, Map, Send, Settings, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import { classicUrl } from "./format";

export interface NavItem {
  label: string;
  icon: LucideIcon;
  /** Route inside the new app */
  to?: string;
  /** Screen still served by the classic studio (migrates in Phase 4) */
  classic?: string;
  /** Extra paths that count as this item being active */
  match?: RegExp;
}

export interface NavGroup { label: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { label: "Studio", items: [
    { label: "Overview", icon: LayoutDashboard, to: "/workspace" },
    { label: "AI Studio", icon: Sparkles, to: "/create" },
    { label: "My projects", icon: FolderOpen, to: "/projects" },
  ] },
  { label: "Production", items: [
    { label: "Storyboard", icon: Clapperboard, to: "/storyboard", match: /^\/projects\/[^/]+\/storyboard/ },
    { label: "Video editor", icon: Film, to: "/editor", match: /^\/projects\/[^/]+\/editor/ },
    { label: "Publishing", icon: Send, classic: classicUrl("publish") },
  ] },
  { label: "Insights", items: [{ label: "Analytics", icon: BarChart3, classic: classicUrl("analytics") }] },
  { label: "Workspace", items: [
    { label: "Account settings", icon: UserRound, classic: classicUrl("account") },
    { label: "Studio settings", icon: Settings, classic: classicUrl("settings") },
    { label: "Development plan", icon: Map, classic: classicUrl("plan") },
  ] },
];

export const MOBILE_TABS: NavItem[] = [
  { label: "Overview", icon: LayoutDashboard, to: "/workspace" },
  { label: "Create", icon: Sparkles, to: "/create" },
  { label: "Projects", icon: FolderOpen, to: "/projects", match: /^\/projects\// },
  { label: "Publish", icon: Send, classic: classicUrl("publish") },
];
