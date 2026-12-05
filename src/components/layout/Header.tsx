"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { formatOVK } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { Building2, Store, User, LogOut, Coins, Settings } from "lucide-react";
import { signOut } from "@/actions/auth";

const authRoutes = ["/login", "/register"];

export function Header() {
  const pathname = usePathname();
  const { user, profile, isLoading } = useGame();
  const { openSettings, settings } = useSettings();

  const isAuthPage = authRoutes.some((route) => pathname.startsWith(route));
  const showGameUI = user && profile && !isAuthPage;

  const displayBalance = settings.compactNumbers
    ? formatCompact(profile?.balance_ovk || 0)
    : formatOVK(profile?.balance_ovk || 0);

  const navItems = [
    { href: "/office", label: "Офис", icon: Building2 },
    { href: "/shop", label: "Магазин", icon: Store },
  ];

  return (
    <header className="sticky top-0 z-50 glass border-b border-dark-border">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-ovk-600 flex items-center justify-center">
              <Coins className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gradient-ovk hidden sm:block">
              OVK Miner
            </span>
          </Link>

          {showGameUI && (
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-lg transition-all",
                      isActive
                        ? "bg-ovk-600/20 text-ovk-400"
                        : "text-dark-muted hover:text-dark-text hover:bg-dark-card/50"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2 md:gap-4">
            {showGameUI && (
              <>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-dark-card border border-dark-border">
                  <Coins className="w-4 h-4 text-ovk-400" />
                  <span className="font-mono font-semibold text-ovk-400">
                    {isLoading ? "..." : displayBalance}
                  </span>
                  <span className="text-dark-muted text-sm hidden sm:inline">OVK</span>
                </div>

                <button
                  onClick={openSettings}
                  className="flex items-center justify-center w-9 h-9 rounded-lg text-dark-muted hover:text-dark-text hover:bg-dark-card/50 transition-all"
                  title="Настройки"
                >
                  <Settings className="w-5 h-5" />
                </button>

                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-dark-muted hover:text-dark-text hover:bg-dark-card/50 transition-all"
                    title="Выйти"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="hidden sm:block">Выйти</span>
                  </button>
                </form>
              </>
            )}

            {!user && !isLoading && !isAuthPage && (
              <Link
                href="/login"
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-ovk-600 hover:bg-ovk-500 text-white transition-all"
              >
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
