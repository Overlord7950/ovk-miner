"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { Building2, Store, Package } from "lucide-react";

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
      href: "/office#inventory",
      label: "Инвентарь",
      icon: Package,
      badge: stats?.inventoryMiners.length ? String(stats.inventoryMiners.length) : null,
    },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 glass border-t border-dark-border safe-area-bottom">
      <div className="flex items-center justify-around h-16">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href.includes("#") && pathname === "/office");

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2 px-4 rounded-lg transition-all relative",
                isActive
                  ? "text-ovk-400"
                  : "text-dark-muted"
              )}
            >
              <div className="relative">
                <Icon className="w-6 h-6" />
                {item.badge && (
                  <span className="absolute -top-1 -right-2 min-w-[18px] h-[18px] flex items-center justify-center text-[10px] font-bold bg-ovk-600 text-white rounded-full px-1">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-xs">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
