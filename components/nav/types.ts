export type NavLink = {
  href: string;
  label: string;
};

export type NavAreaKey = "public" | "akun" | "org" | "platform";

export type WorkspaceAreaKey = Exclude<NavAreaKey, "public">;

export type WorkspaceArea = NavLink & {
  key: WorkspaceAreaKey;
};

export type NavIcon =
  | "home"
  | "dashboard"
  | "event"
  | "staff"
  | "profile"
  | "registrations"
  | "password"
  | "organizers"
  | "audit";

export type NavSection = NavLink & {
  icon?: NavIcon;
};

export type NavUser = {
  displayName: string;
  username: string;
  roleLabel: string;
};

export type Workspace = {
  label: string;
  name: string;
  badge?: string;
  badgeTone?: "neutral" | "success" | "warning" | "danger" | "info";
};
