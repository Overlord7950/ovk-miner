"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import { StatsPanel } from "@/components/office/StatsPanel";
import { OfficeGrid } from "@/components/office/OfficeGrid";
import { GeneratorPanel } from "@/components/generators/GeneratorPanel";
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
          <div className="relative inline-block">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-ovk-500/20 to-ovk-600/20 flex items-center justify-center mb-4 animate-pulse">
              <Cpu className="w-10 h-10 text-ovk-400" />
            </div>
            <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-ovk-500 animate-ping" />
          </div>
          <p className="text-dark-muted font-medium">Загрузка майнинг-офиса...</p>
          <div className="flex items-center justify-center gap-2 mt-2 text-xs text-dark-muted">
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
    <div className="min-h-screen bg-gradient-to-b from-dark-bg via-dark-bg to-dark-card/50">
      <div className="container mx-auto px-4 py-6">
        <div className="mb-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-ovk-500 to-ovk-600 flex items-center justify-center shadow-lg shadow-ovk-500/20">
              <Cpu className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Майнинг-офис</h1>
              <p className="text-dark-muted text-sm">
                {stats ? (
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-ovk-500 animate-pulse" />
                    {stats.usedSlots} из {profile?.office_slots || 0} майнеров работают
                  </span>
                ) : (
                  "Управляйте своими майнерами"
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-[340px_1fr] gap-6">
          <aside className="order-2 lg:order-1 space-y-6">
            <StatsPanel />
          </aside>

          <main className="order-1 lg:order-2 space-y-6">
            <GeneratorPanel />
            <OfficeGrid />
          </main>
        </div>
      </div>
    </div>
  );
}
