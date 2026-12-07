"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { formatOVK, formatOVKRate } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { Building2, Store, User, LogOut, Settings, Cpu, Gamepad2 } from "lucide-react";
import { signOut } from "@/actions/auth";

const authRoutes = ["/login", "/register"];

export function Header() {
  const pathname = usePathname();
  const { user, profile, stats, isLoading } = useGame();
  const { openSettings, settings } = useSettings();

  const isAuthPage = authRoutes.some((route) => pathname.startsWith(route));
  const showGameUI = user && profile && !isAuthPage;

  const displayBalance = settings.compactNumbers
    ? formatCompact(profile?.balance_ovk || 0)
    : formatOVK(profile?.balance_ovk || 0);

  const navItems = [
    { href: "/office", label: "Офис", icon: Building2 },
    { href: "/shop", label: "Магазин", icon: Store },
    { href: "/arcade", label: "Аркада", icon: Gamepad2 },
  ];

  return (
    <header className="px-header">
      <div className="container mx-auto px-3 md:px-4">
        <div className="flex items-center justify-between gap-2 h-14 md:h-16">
          <Link href="/" className="flex items-center gap-2">
            <span className="px-coin px-coin-lg" aria-hidden />
            <span className="px-title text-[10px] md:text-[12px] hidden sm:block">
              OVK <span className="text-px-green">Miner</span>
            </span>
          </Link>

          {showGameUI && (
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn("px-tab", isActive && "px-tab-active")}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2 md:gap-3">
            {showGameUI && (
              <>
                {/* Мощность игрока (аналог hashrate): эффективный доход OVK/мин */}
                {stats && (
                  <div className="px-chip hidden lg:inline-flex" title="Мощность майнинга">
                    <Cpu className={cn("w-4 h-4", stats.isPowerDeficit ? "text-px-red" : "text-px-cyan")} />
                    <span
                      className={cn(
                        "font-pixel text-[9px]",
                        stats.isPowerDeficit ? "text-px-red" : "text-px-cyan"
                      )}
                    >
                      {formatOVKRate(stats.effectiveOvkPerMinute)}/м
                    </span>
                  </div>
                )}

                {stats && stats.boostPercent > 0 && (
                  <Link href="/arcade" className="px-chip hidden sm:inline-flex" title="Активный буст аркады">
                    <Gamepad2 className="w-4 h-4 text-px-yellow" />
                    <span className="font-pixel text-[9px] text-px-yellow">
                      +{stats.boostPercent.toFixed(1)}%
                    </span>
                  </Link>
                )}

                <div className="px-chip" title="Баланс OVK">
                  <span className="px-coin px-coin-sm" aria-hidden />
                  <span className="font-pixel text-[9px] md:text-[10px] text-px-yellow">
                    {isLoading ? "..." : displayBalance}
                  </span>
                  <span className="font-pixel text-[7px] text-dark-muted hidden sm:inline">OVK</span>
                </div>

                <button
                  onClick={openSettings}
                  className="px-btn px-btn-secondary px-btn-icon"
                  title="Настройки"
                  aria-label="Настройки"
                >
                  <Settings className="w-4 h-4" />
                </button>

                <form action={signOut}>
                  <button
                    type="submit"
                    className="px-btn px-btn-ghost px-btn-sm"
                    title="Выйти"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="hidden sm:block">Выйти</span>
                  </button>
                </form>
              </>
            )}

            {!user && !isLoading && !isAuthPage && (
              <Link href="/login" className="px-btn px-btn-primary px-btn-md">
                <User className="w-4 h-4" />
                Войти
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function formatCompact(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(2);
}
