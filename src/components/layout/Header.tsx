"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { formatOVK } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { Building2, Store, User, LogOut, Coins } from "lucide-react";
import { signOut } from "@/actions/auth";

export function Header() {
  const pathname = usePathname();
  const { user, profile, isLoading } = useGame();

  const navItems = [
    { href: "/office", label: "Офис", icon: Building2 },
    { href: "/shop", label: "Магазин", icon: Store },
  ];

  return (
    <header className="sticky top-0 z-50 glass border-b border-dark-border">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-ovk-600 flex items-center justify-center">
              <Coins className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gradient-ovk hidden sm:block">
              OVK Miner
            </span>
          </Link>

          {/* Desktop Navigation */}
          {user && (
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

          {/* Right side: Balance & Profile */}
          <div className="flex items-center gap-4">
            {user && profile && (
              <>
                {/* Balance */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-dark-card border border-dark-border">
                  <Coins className="w-4 h-4 text-ovk-400" />
                  <span className="font-mono font-semibold text-ovk-400">
                    {isLoading ? "..." : formatOVK(profile.balance_ovk)}
                  </span>
                  <span className="text-dark-muted text-sm">OVK</span>
                </div>

                {/* Profile dropdown (simplified) */}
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

            {!user && !isLoading && (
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
