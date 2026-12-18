import {
  BarChart3,
  Briefcase,
  Compass,
  FileText,
  Handshake,
  Heart,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  Map,
  Megaphone,
  MessageSquare,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Target,
  UserCircle,
  Users,
  CalendarDays,
  ClipboardList,
  type LucideIcon,
} from "lucide-react";
import { PHASE } from "@/lib/constants";
import type { Role } from "@/lib/types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  phase: number;
}

const ent = (p: string) => `/entrepreneur/${p}`;

export const NAV: Record<Role, NavItem[]> = {
  entrepreneur: [
    { label: "Overview", href: ent("dashboard"), icon: LayoutDashboard, phase: 1 },
    { label: "My Startup Ideas", href: ent("startups"), icon: Lightbulb, phase: 1 },
    { label: "AI Idea Validation", href: ent("validation"), icon: Sparkles, phase: 1 },
    { label: "Market Analysis", href: ent("market"), icon: BarChart3, phase: 2 },
    { label: "SWOT Analysis", href: ent("swot"), icon: Target, phase: 2 },
    { label: "Competitor Analysis", href: ent("competitors"), icon: Search, phase: 2 },
    { label: "Marketing Strategies", href: ent("marketing"), icon: Megaphone, phase: 2 },
    { label: "Business Plan", href: ent("business-plan"), icon: FileText, phase: 2 },
    { label: "Investor Connect", href: ent("investors"), icon: Briefcase, phase: 3 },
    { label: "Mentor Connect", href: ent("mentors"), icon: Handshake, phase: 3 },
    { label: "Startup Roadmap", href: ent("roadmap"), icon: Map, phase: 4 },
    { label: "Messages", href: "/messages", icon: MessageSquare, phase: 3 },
    { label: "Settings", href: "/settings", icon: Settings, phase: 1 },
  ],
  investor: [
    { label: "Overview", href: "/investor/dashboard", icon: LayoutDashboard, phase: 1 },
    { label: "Discover Startups", href: "/investor/discover", icon: Compass, phase: 3 },
    { label: "Saved Startups", href: "/investor/saved", icon: Heart, phase: 3 },
    { label: "Investment Interests", href: "/investor/interests", icon: LineChart, phase: 3 },
    { label: "Connection Requests", href: "/investor/connections", icon: Users, phase: 3 },
    { label: "Messages", href: "/messages", icon: MessageSquare, phase: 3 },
    { label: "Profile", href: "/investor/profile", icon: UserCircle, phase: 3 },
    { label: "Settings", href: "/settings", icon: Settings, phase: 1 },
  ],
  mentor: [
    { label: "Overview", href: "/mentor/dashboard", icon: LayoutDashboard, phase: 1 },
    { label: "My Profile", href: "/mentor/profile", icon: UserCircle, phase: 3 },
    { label: "Mentorship Requests", href: "/mentor/requests", icon: Handshake, phase: 3 },
    { label: "Assigned Startups", href: "/mentor/startups", icon: Rocket, phase: 3 },
    { label: "Sessions", href: "/mentor/sessions", icon: CalendarDays, phase: 3 },
    { label: "Feedback", href: "/mentor/feedback", icon: ClipboardList, phase: 3 },
    { label: "Messages", href: "/messages", icon: MessageSquare, phase: 3 },
    { label: "Settings", href: "/settings", icon: Settings, phase: 1 },
  ],
};

/** Items whose phase is later than PHASE render disabled with an honest "Available in Phase N" label. */
export function isAvailable(item: { phase: number }): boolean {
  return item.phase <= PHASE;
}

export interface QuickAction {
  label: string;
  href: string;
  icon: LucideIcon;
  phase: number;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { label: "Validate New Idea", href: "/entrepreneur/startups/new", icon: Sparkles, phase: 1 },
  { label: "Generate Business Plan", href: "/entrepreneur/business-plan", icon: FileText, phase: 2 },
  { label: "Find Investors", href: "/entrepreneur/investors", icon: Briefcase, phase: 3 },
  { label: "Connect With Mentor", href: "/entrepreneur/mentors", icon: Handshake, phase: 3 },
];

export const ACCOUNT_ITEMS = [
  { label: "Profile", href: "/entrepreneur/profile" },
  { label: "Settings", href: "/settings" },
];
