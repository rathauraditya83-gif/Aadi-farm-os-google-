/**
 * Floating, pill-shaped bottom navigation — flagship app feel.
 * Glass surface with elevated shadow, terracotta active state.
 */

import { Link } from "@tanstack/react-router";
import {
  BarChart3,
  Droplets,
  Home,
  MoreHorizontal,
  Users,
  type LucideIcon,
} from "lucide-react";

type NavItem = {
  to: "/" | "/farmers" | "/irrigation" | "/reports" | "/more";
  label: string;
  icon: LucideIcon;
  exact?: boolean;
};

const ITEMS: NavItem[] = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/farmers", label: "Farmers", icon: Users },
  { to: "/irrigation", label: "Paani", icon: Droplets },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/more", label: "More", icon: MoreHorizontal },
];

export function BottomNav() {
  return (
    <nav
      aria-label="Primary"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)" }}
    >
      <ul className="pointer-events-auto glass-card grid w-full max-w-md grid-cols-5 gap-1 rounded-[28px] p-2 shadow-float">
        {ITEMS.map(({ to, label, icon: Icon, exact }) => (
          <li key={to} className="flex">
            <Link
              to={to}
              activeOptions={{ exact: exact ?? false }}
              className="group relative flex w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-2 text-[10px] font-semibold text-ink-muted transition-all duration-200 data-[status=active]:text-primary-foreground"
              data-touch-target
            >
              <span
                aria-hidden
                className="absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-200 group-data-[status=active]:opacity-100 bg-gradient-hero shadow-card"
              />
              <span className="relative flex items-center justify-center">
                <Icon className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <span className="relative leading-none tracking-wide">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
