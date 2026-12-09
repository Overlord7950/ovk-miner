"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import { ShopGrid } from "@/components/shop/ShopGrid";
import { LiveStatusBar } from "@/components/office/LiveStatusBar";
import { GeneratorShopSection } from "@/components/shop/GeneratorShopSection";
import { DecorShopSection } from "@/components/shop/DecorShopSection";
import { LootBoxSection } from "@/components/shop/LootBoxSection";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatOVK } from "@/lib/utils";
import { Coins, Loader2, Store, AlertTriangle, RefreshCw, Activity, Cpu, Zap, Sparkles, Box } from "lucide-react";
import { cn } from "@/lib/utils";

type TabType = "miners" | "generators" | "decor" | "cases";

const TABS: TabType[] = ["miners", "generators", "decor", "cases"];

export default function ShopPage() {
  const { user, profile, stats, isLoading, error } = useGame();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>("miners");

  useEffect(() => {
    const hash = window.location.hash.replace("#", "") as TabType;
    if (TABS.includes(hash)) setActiveTab(hash);
  }, []);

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
      <div className="pxl-shop-loading">
        <div className="pxl-loader-box">
          <Loader2 className="w-8 h-8 animate-spin text-ovk-400" />
          <p className="text-dark-muted">Загрузка магазина...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pxl-shop-error">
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
    <div className="pxl-shop-page">
      <div className="pxl-shop-container">
        <LiveStatusBar className="mb-3" />
        <div className="pxl-shop-header">
          <div className="pxl-shop-title-row">
            <div className="pxl-shop-icon">
              <Store className="w-5 h-5 md:w-6 md:h-6" />
            </div>
            <div>
              <h1 className="pxl-shop-title">Магазин</h1>
              <p className="pxl-shop-subtitle">Оборудование для майнинг-офиса</p>
            </div>
          </div>

          <div className="pxl-shop-balance">
            <div className="pxl-balance-box">
              <Coins className="w-5 h-5 text-ovk-400" />
              <div>
                <div className="pxl-balance-label">Баланс</div>
                <div className="pxl-balance-value">
                  {profile ? formatOVK(profile.balance_ovk) : "..."} OVK
                </div>
              </div>
            </div>
            {stats && stats.effectiveOvkPerMinute > 0 && (
              <div className="pxl-income-box">
                <Activity className="w-4 h-4 text-blue-400" />
                <span>+{stats.effectiveOvkPerMinute.toFixed(2)}/мин</span>
              </div>
            )}
          </div>
        </div>

        <div className="pxl-shop-tabs">
          <button
            onClick={() => setActiveTab("miners")}
            className={cn(
              "pxl-tab",
              activeTab === "miners" && "pxl-tab-active"
            )}
          >
            <Cpu className="w-4 h-4" />
            <span>Майнеры</span>
          </button>
          <button
            onClick={() => setActiveTab("generators")}
            className={cn(
              "pxl-tab",
              activeTab === "generators" && "pxl-tab-active"
            )}
          >
            <Zap className="w-4 h-4" />
            <span>Генераторы</span>
          </button>
          <button
            onClick={() => setActiveTab("decor")}
            className={cn(
              "pxl-tab",
              activeTab === "decor" && "pxl-tab-active"
            )}
          >
            <Sparkles className="w-4 h-4" />
            <span>Декор</span>
          </button>
          <button
            onClick={() => setActiveTab("cases")}
            className={cn(
              "pxl-tab",
              activeTab === "cases" && "pxl-tab-active"
            )}
          >
            <Box className="w-4 h-4" />
            <span>Кейсы</span>
          </button>
        </div>

        <div className="pxl-shop-content">
          {activeTab === "miners" && <ShopGrid />}
          {activeTab === "generators" && <GeneratorShopSection />}
          {activeTab === "decor" && <DecorShopSection />}
          {activeTab === "cases" && <LootBoxSection />}
        </div>
      </div>
    </div>
  );
}
