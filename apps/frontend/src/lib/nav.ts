import { BarChart3, Clapperboard, Film, FolderOpen, LayoutDashboard, Map, Send, Settings, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import { classicUrl } from "./format";

export interface NavItem {
  label: string;
  icon: LucideIcon;
  /** Route inside the new app */
  to?: string;
  /** Screen still served by the classic studio (migrates in Phase 3 or 4) */
  classic?: string;
}

export interface NavGroup { label: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { label: "Studio", items: [
    { label: "Overview", icon: LayoutDashboard, to: "/workspace" },
    { label: "Create video", icon: Sparkles, classic: classicUrl("create") },
    { label: "My projects", icon: FolderOpen, classic: classicUrl("projects") },
  ] },
  { label: "Production", items: [
    { label: "Script and storyboard", icon: Clapperboard, classic: classicUrl("studio") },
    { label: "Video editor", icon: Film, classic: classicUrl("editor") },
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
  { label: "Create", icon: Sparkles, classic: classicUrl("create") },
  { label: "Projects", icon: FolderOpen, classic: classicUrl("projects") },
  { label: "Publish", icon: Send, classic: classicUrl("publish") },
];
