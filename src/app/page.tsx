"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useGame } from "@/context/GameContext";
import { Button } from "@/components/ui/Button";
import { Coins, Server, TrendingUp, Zap, ArrowRight, Loader2 } from "lucide-react";

export default function HomePage() {
  const { user, isLoading } = useGame();
  const router = useRouter();

  // Redirect to office if already logged in
  useEffect(() => {
    if (!isLoading && user) {
      router.push("/office");
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-ovk-400" />
      </div>
    );
  }

  if (user) {
    return null; // Redirecting...
  }

  return (
    <div className="min-h-[80vh]">
      {/* Hero Section */}
      <section className="container mx-auto px-4 py-16 md:py-24">
        <div className="max-w-4xl mx-auto text-center">
          {/* Logo */}
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-ovk-600 mb-8 glow-ovk">
            <Coins className="w-10 h-10 text-white" />
          </div>

          {/* Title */}
          <h1 className="text-4xl md:text-6xl font-bold mb-6">
            <span className="text-gradient-ovk">OVK Miner</span>
          </h1>

          <p className="text-xl md:text-2xl text-dark-muted mb-8 max-w-2xl mx-auto">
            Симулятор майнинг-офиса. Собирай майнеры, развивай офис, зарабатывай OVK — даже когда оффлайн!
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/register">
              <Button size="lg" className="min-w-[200px]">
                Начать играть
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="secondary" size="lg" className="min-w-[200px]">
                Войти в аккаунт
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="container mx-auto px-4 py-16">
        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {/* Feature 1 */}
          <div className="card text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-ovk-500/10 mb-4">
              <Server className="w-7 h-7 text-ovk-400" />
            </div>
            <h3 className="text-lg font-semibold mb-2">100 уникальных майнеров</h3>
            <p className="text-dark-muted">
              От простой USB-флешки до Солнечного датацентра. 10 тиров прогрессии!
            </p>
          </div>

          {/* Feature 2 */}
          <div className="card text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-blue-500/10 mb-4">
              <TrendingUp className="w-7 h-7 text-blue-400" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Пассивный доход</h3>
            <p className="text-dark-muted">
              Зарабатывай OVK 24/7, даже когда не в игре. Оффлайн-добыча работает!
            </p>
          </div>

          {/* Feature 3 */}
          <div className="card text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-yellow-500/10 mb-4">
              <Zap className="w-7 h-7 text-yellow-400" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Кросс-платформа</h3>
            <p className="text-dark-muted">
              Играй на телефоне и компьютере с одним аккаунтом. Прогресс синхронизируется!
            </p>
          </div>
        </div>
      </section>

      {/* Stats Preview */}
      <section className="container mx-auto px-4 py-16">
        <div className="card max-w-2xl mx-auto">
          <h3 className="text-lg font-semibold text-center mb-6">Начни свой путь</h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-3xl font-bold text-ovk-400">1</div>
              <div className="text-sm text-dark-muted">Стартовый OVK</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-blue-400">6</div>
              <div className="text-sm text-dark-muted">Слотов в офисе</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-purple-400">100</div>
              <div className="text-sm text-dark-muted">Майнеров в игре</div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="container mx-auto px-4 py-8 text-center text-dark-muted text-sm">
        <p>OVK Miner &copy; 2024. Создано с помощью Next.js и Supabase.</p>
      </footer>
    </div>
  );
}
