"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import { ShopGrid } from "@/components/shop/ShopGrid";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatOVK } from "@/lib/utils";
import { Coins, Loader2, Store, AlertTriangle, RefreshCw } from "lucide-react";

export default function ShopPage() {
  const { user, profile, isLoading, error } = useGame();
  const router = useRouter();

  // Redirect to login if not authenticated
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
    return null; // Redirecting...
  }

  return (
    <div className="container mx-auto px-4 py-6">
      {/* Header with balance */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-ovk-600 flex items-center justify-center">
            <Store className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Магазин майнеров</h1>
            <p className="text-dark-muted text-sm">
              Выберите и купите новые майнеры для своего офиса
            </p>
          </div>
        </div>

        {/* Balance card */}
        <Card className="sm:min-w-[200px]">
          <CardContent className="py-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-ovk-500/10 flex items-center justify-center">
              <Coins className="w-5 h-5 text-ovk-400" />
            </div>
            <div>
              <div className="text-xs text-dark-muted">Ваш баланс</div>
              <div className="text-lg font-bold text-ovk-400 font-mono">
                {profile ? formatOVK(profile.balance_ovk) : "..."} OVK
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Shop Grid */}
      <ShopGrid />
    </div>
  );
}
