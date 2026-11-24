import {
  Building2,
  Calendar,
  CheckSquare,
  ContactRound,
  FileText,
  LayoutDashboard,
  type LucideIcon,
  Phone,
  UserPlus,
  Users,
} from "lucide-react";

export type NavBadge = "new" | "updated" | "soon";

export interface NavSubItem {
  id: string;
  title: string;
  url: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

interface NavItemBase {
  id: string;
  title: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

export interface NavMainLinkItem extends NavItemBase {
  url: string;
  subItems?: never;
}

export interface NavMainParentItem extends NavItemBase {
  subItems: NavSubItem[];
}

export type NavMainItem = NavMainLinkItem | NavMainParentItem;

export interface NavGroup {
  id: number;
  label?: string;
  /** Shown to Platform Admins only. The pages themselves also check the role. */
  adminOnly?: boolean;
  items: NavMainItem[];
}

export const sidebarItems: NavGroup[] = [
  {
    id: 1,
    label: "Operations",
    items: [
      { id: "overview", title: "Overview", url: "/dashboard/overview", icon: LayoutDashboard },
      { id: "calls", title: "Calls", url: "/dashboard/calls", icon: Phone },
      { id: "customers", title: "Customers", url: "/dashboard/customers", icon: ContactRound },
      { id: "leads", title: "Leads", url: "/dashboard/leads", icon: UserPlus },
      { id: "appointments", title: "Appointments", url: "/dashboard/appointments", icon: Calendar },
      { id: "tasks", title: "Tasks", url: "/dashboard/tasks", icon: CheckSquare },
      { id: "report", title: "Clinic report", url: "/dashboard/report", icon: FileText },
    ],
  },
  {
    id: 2,
    label: "Admin",
    adminOnly: true,
    items: [
      { id: "clinics", title: "Clinics", url: "/dashboard/clinics", icon: Building2 },
      { id: "team", title: "Team", url: "/dashboard/team", icon: Users },
    ],
  },
];

export function visibleSidebarItems(isAdmin: boolean): NavGroup[] {
  return sidebarItems.filter((group) => isAdmin || !group.adminOnly);
}
