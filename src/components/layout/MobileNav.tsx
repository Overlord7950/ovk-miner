"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { Building2, Store, Package, Gamepad2 } from "lucide-react";

const authRoutes = ["/login", "/register"];

export function MobileNav() {
  const pathname = usePathname();
  const { user, stats } = useGame();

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
      href: "/shop",
      label: "Магазин",
      icon: Store,
      badge: null,
    },
    {
      href: "/arcade",
      label: "Аркада",
      icon: Gamepad2,
      badge: stats && stats.boostPercent > 0 ? `+${Math.round(stats.boostPercent)}%` : null,
    },
    {
      href: "/office#inventory",
      label: "Инвентарь",
      icon: Package,
      badge: stats?.inventoryMiners.length ? String(stats.inventoryMiners.length) : null,
    },
  ];

  return (
    <nav className="px-mobile-nav md:hidden">
      <div className="flex items-center justify-around h-16 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href === "/arcade" && pathname.startsWith("/arcade/")) ||
            (item.href.includes("#") && pathname === "/office");

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("px-mobile-tab", isActive && "px-mobile-tab-active")}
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
