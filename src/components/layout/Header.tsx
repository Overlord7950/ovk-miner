"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { formatOVK, formatOVKRate } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { Building2, Store, User, LogOut, Settings, Cpu, Target, Server, Ticket, Gem, ArrowLeftRight } from "lucide-react";
import { PixelGem, VipBadge } from "@/components/donate/PixelIcons";
import { useOfficeUi } from "@/context/OfficeUiContext";
import { useDatacenterAlerts } from "@/hooks/useDatacenterAlerts";
import { LevelBar } from "@/components/progress/LevelBar";
import { useProgress } from "@/context/ProgressContext";
import { signOut } from "@/actions/auth";

const authRoutes = ["/login", "/register"];

export function Header() {
  const pathname = usePathname();
  const { user, profile, stats, isLoading } = useGame();
  const { openSettings, settings } = useSettings();
  const { counts } = useProgress();
  const { openDatacenter, datacenterOpen } = useOfficeUi();
  const dcAlerts = useDatacenterAlerts();

  const isAuthPage = authRoutes.some((route) => pathname.startsWith(route));
  const showGameUI = user && profile && !isAuthPage;

  const displayBalance = settings.compactNumbers
    ? formatCompact(profile?.balance_ovk || 0)
    : formatOVK(profile?.balance_ovk || 0);

  const navItems = [
    { href: "/office", label: "Офис", icon: Building2 },
    { href: "/shop", label: "Магазин", icon: Store },
    { href: "/missions", label: "Миссии", icon: Target },
    { href: "/pass", label: "Пропуск", icon: Ticket },
    { href: "/market", label: "Биржа", icon: ArrowLeftRight },
    { href: "/donate", label: "Донат", icon: Gem },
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
                const claimCount = item.href === "/missions" ? counts.total : 0;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn("px-tab relative", isActive && "px-tab-active", claimCount > 0 && "px-tab-claim")}
                    title={claimCount > 0 ? `Незабранных наград: ${claimCount}` : undefined}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                    {claimCount > 0 && <span className="px-claim-badge">{claimCount > 99 ? "99+" : claimCount}</span>}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={openDatacenter}
                className={cn("px-tab relative", datacenterOpen && "px-tab-active", dcAlerts.count > 0 && "px-tab-claim")}
                title={dcAlerts.title}
                aria-haspopup="dialog"
              >
                <Server className="w-4 h-4" />
                Дата-центр
                {dcAlerts.count > 0 && (
                  <span className={cn("px-claim-badge", dcAlerts.overheated && "dc-badge-hot")}>
                    {dcAlerts.fullBuffers > 0 ? (dcAlerts.fullBuffers > 99 ? "99+" : dcAlerts.fullBuffers) : "!"}
                  </span>
                )}
              </button>
            </nav>
          )}

          <div className="flex items-center gap-2 md:gap-3">
            {showGameUI && (
              <>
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

                {profile && <LevelBar exp={profile.exp} level={profile.player_level} compact className="hidden sm:inline-flex" />}
                {profile && Number(profile.prestige_level ?? 0) > 0 && (
                  <span className="pcard-prestige hidden sm:inline-flex" title="Престиж: миграций дата-центра">
                    P{profile.prestige_level}
                  </span>
                )}

                <div className="px-chip" title="Баланс OVK">
                  <span className="px-coin px-coin-sm" aria-hidden />
                  <span className="font-pixel text-[9px] md:text-[10px] text-px-yellow">
                    {isLoading ? "..." : displayBalance}
                  </span>
                  <span className="font-pixel text-[7px] text-dark-muted hidden sm:inline">OVK</span>
                </div>

                <Link href="/donate" className="px-chip" title="Gems — открыть донат">
                  <PixelGem size={14} />
                  <span className="font-pixel text-[9px] md:text-[10px] text-px-cyan">
                    {isLoading ? "..." : formatCompactInt(Number(profile?.gems ?? 0))}
                  </span>
                  <VipBadge vipUntil={profile?.vip_until} className="ml-1" />
                </Link>

                <button
                  type="button"
                  onClick={openDatacenter}
                  className={cn("px-btn px-btn-secondary px-btn-icon relative md:hidden", dcAlerts.count > 0 && "px-tab-claim")}
                  title={dcAlerts.title}
                  aria-label="Дата-центр"
                >
                  <Server className="w-4 h-4" />
                  {dcAlerts.count > 0 && (
                    <span className={cn("px-claim-badge", dcAlerts.overheated && "dc-badge-hot")}>
                      {dcAlerts.fullBuffers > 0 ? (dcAlerts.fullBuffers > 99 ? "99+" : dcAlerts.fullBuffers) : "!"}
                    </span>
                  )}
                </button>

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

function formatCompactInt(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.max(0, Math.floor(value)));
}

function formatCompact(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(2);
}
