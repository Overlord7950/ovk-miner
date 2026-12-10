"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { useProgress } from "@/context/ProgressContext";
import { ArrowLeftRight, Building2, Store, Package, Target, Ticket } from "lucide-react";
import { useOfficeUi } from "@/context/OfficeUiContext";

const authRoutes = ["/login", "/register"];

export function MobileNav() {
  const pathname = usePathname();
  const { user, stats } = useGame();
  const { counts } = useProgress();
  const { inventoryOpen, openInventory, closeInventory } = useOfficeUi();

  const isAuthPage = authRoutes.some((route) => pathname.startsWith(route));

  if (!user || isAuthPage) return null;

  const navItems = [
    {
      href: "/office",
      label: "Офис",
      icon: Building2,
      badge: stats ? `${stats.usedSlots}/${stats.usedSlots + stats.availableSlots}` : null,
    },
    {
      href: "/missions",
      label: "Миссии",
      icon: Target,
      badge: counts.total > 0 ? String(counts.total) : null,
    },
    {
      href: "/shop",
      label: "Магазин",
      icon: Store,
      badge: null,
    },
    {
      href: "/market",
      label: "Биржа",
      icon: ArrowLeftRight,
      badge: null,
    },
    {
      href: "/pass",
      label: "Пропуск",
      icon: Ticket,
      badge: null,
    },
    {
      href: "/office?inventory",
      label: "Инвентарь",
      icon: Package,
      badge: stats?.inventoryMiners.length ? String(stats.inventoryMiners.length) : null,
    },
  ];

  return (
    <nav className="px-mobile-nav md:hidden">
      <div className="px-mobile-nav-row">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isInventory = item.href === "/office?inventory";
          const isActive = isInventory ? inventoryOpen : pathname === item.href && !inventoryOpen;

          return (
            <Link
              key={item.href}
              href={isInventory ? "/office" : item.href}
              onClick={() => {
                if (isInventory) openInventory();
                else closeInventory();
              }}
              aria-pressed={isInventory ? inventoryOpen : undefined}
              className={cn(
                "px-mobile-tab",
                isActive && "px-mobile-tab-active",
                item.href === "/missions" && counts.total > 0 && "px-mobile-tab-claim"
              )}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.badge && (
                  <span
                    className="px-badge absolute -top-2 -right-4"
                    style={{ background: "var(--px-green-dk)" }}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
