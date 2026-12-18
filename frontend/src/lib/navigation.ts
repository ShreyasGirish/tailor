export type NavIconKey = "profile" | "tailor" | "interview" | "applications";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
}

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { label: "Profile", href: "/profile", icon: "profile" },
  { label: "Job Tailor", href: "/job-tailor", icon: "tailor" },
  { label: "Interview Prep", href: "/interview-prep", icon: "interview" },
  { label: "Applications", href: "/applications", icon: "applications" },
] as const;
