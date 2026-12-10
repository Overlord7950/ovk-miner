"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import { getMinerCapacity } from "@/lib/game/placement";
import { StatsPanel2D } from "@/components/office/StatsPanel2D";
import { PixelRoom } from "@/components/room/PixelRoom";
import { OfflineEarningsModal } from "@/components/office/OfflineEarningsModal";
import { InventoryDock } from "@/components/office/InventoryDock";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Loader2, AlertTriangle, RefreshCw, Cpu, Wifi } from "lucide-react";

export default function OfficePage() {
  const { user, isLoading, error, profile, stats } = useGame();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

  const handleRetry = async () => {
    window.location.reload();
  };

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <div className="relative inline-block mb-4">
            <div className="px-icon !w-16 !h-16 animate-pulse">
              <Cpu className="w-8 h-8" />
            </div>
          </div>
          <p className="px-title text-[10px]">Загрузка майнинг-офиса...</p>
          <div className="flex items-center justify-center gap-2 mt-2 px-label">
            <Wifi className="w-3 h-3 animate-pulse" />
            <span>Синхронизация данных</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4">
        <Card className="w-full max-w-md border-red-500/30">
          <CardContent className="py-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8 text-red-400" />
            </div>
            <h2 className="text-xl font-bold mb-2">Ошибка загрузки</h2>
            <p className="text-dark-muted mb-6 text-sm">{error}</p>
            <Button onClick={handleRetry} className="w-full">
              <RefreshCw className="w-4 h-4 mr-2" />
              Попробовать снова
            </Button>
            <div className="mt-6 p-4 rounded-xl bg-dark-bg/50 text-left">
              <p className="text-xs text-dark-muted mb-2 font-medium">Проверьте:</p>
              <ul className="text-xs text-dark-muted space-y-1">
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-ovk-500" />
                  Ключи Supabase в .env.local
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-ovk-500" />
                  SQL-схема в Supabase SQL Editor
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-ovk-500" />
                  Подключение к интернету
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen office-page">
      <div className="container mx-auto px-2 md:px-4 py-4 md:py-6">
        <div className="office-layout">
          <aside className="office-side" aria-label="Инвентарь">
            <InventoryDock />
          </aside>

          <main className="office-main space-y-4">
            <div className="flex items-center gap-3 mb-2">
              <div className="px-icon !w-10 !h-10 md:!w-12 md:!h-12">
                <Cpu className="w-5 h-5 md:w-6 md:h-6" />
              </div>
              <div>
                <h1 className="px-title text-[12px] md:text-[14px]">Майнинг-офис</h1>
                <p className="text-dark-muted text-xs md:text-sm mt-1">
                  {stats ? (
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 bg-px-green animate-blink" />
                      {stats.usedSlots} из {getMinerCapacity(profile)} майнеров работают
                    </span>
                  ) : (
                    "Управляйте своими майнерами"
                  )}
                </p>
              </div>
            </div>

            <PixelRoom />
          </main>

          <aside className="office-stats-col" aria-label="Показатели офиса">
            <StatsPanel2D className="office-side-stats" />
          </aside>
        </div>
      </div>
      <OfflineEarningsModal />
    </div>
  );
}
