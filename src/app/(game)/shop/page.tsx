"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import { ShopGrid } from "@/components/shop/ShopGrid";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatOVK } from "@/lib/utils";
import { Coins, Loader2, Store, AlertTriangle, RefreshCw, Activity } from "lucide-react";

export default function ShopPage() {
  const { user, profile, stats, isLoading, error } = useGame();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

  const handleRetry = () => {
    window.location.reload();
  };

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-ovk-400 mx-auto mb-4" />
          <p className="text-dark-muted">Загрузка магазина...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4">
        <Card className="w-full max-w-md">
          <CardContent className="py-8 text-center">
            <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Ошибка загрузки</h2>
            <p className="text-dark-muted mb-4">{error}</p>
            <Button onClick={handleRetry} className="w-full">
              <RefreshCw className="w-4 h-4 mr-2" />
              Попробовать снова
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-dark-bg via-dark-bg to-dark-card/50">
      <div className="container mx-auto px-2 md:px-4 py-4 md:py-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
              <Store className="w-5 h-5 md:w-6 md:h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold">Магазин майнеров</h1>
              <p className="text-dark-muted text-xs md:text-sm">
                Выберите и купите новые майнеры для офиса
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-xl border-2 border-ovk-500/30 bg-gradient-to-r from-ovk-500/10 to-ovk-600/5 px-4 py-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-ovk-500/20 flex items-center justify-center">
                  <Coins className="w-5 h-5 text-ovk-400" />
                </div>
                <div>
                  <div className="text-xs text-dark-muted">Ваш баланс</div>
                  <div className="text-lg md:text-xl font-bold text-ovk-400 font-mono">
                    {profile ? formatOVK(profile.balance_ovk) : "..."} OVK
                  </div>
                </div>
              </div>
            </div>

            {stats && stats.effectiveOvkPerMinute > 0 && (
              <div className="hidden md:flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/10 border border-blue-500/20">
                <Activity className="w-4 h-4 text-blue-400" />
                <div className="text-sm text-blue-400">
                  +{stats.effectiveOvkPerMinute.toFixed(2)}/мин
                </div>
              </div>
            )}
          </div>
        </div>

        <ShopGrid />
      </div>
    </div>
  );
}
