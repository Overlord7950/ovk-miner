"use client";

import { useState, FormEvent, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { signUp } from "@/actions/auth";
import { Coins } from "lucide-react";
import { useGame } from "@/context/GameContext";

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { user, isLoading: isGameLoading } = useGame();

  useEffect(() => {
    if (!isGameLoading && user) {
      router.replace("/office");
    }
  }, [user, isGameLoading, router]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      setError("Пароли не совпадают");
      setIsLoading(false);
      return;
    }

    try {
      const result = await signUp(formData);

      if (result.success) {
        router.push("/office");
        router.refresh();
      } else {
        setError(result.error || "Произошла ошибка при регистрации");
        setIsLoading(false);
      }
    } catch (err) {
      console.error("Register error:", err);
      setError("Произошла ошибка. Попробуйте снова.");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-ovk-600 mx-auto mb-4">
            <Coins className="w-7 h-7 text-white" />
          </div>
          <CardTitle className="text-2xl">Регистрация</CardTitle>
          <p className="text-dark-muted text-sm mt-2">
            Создайте аккаунт и начните майнить OVK
          </p>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              name="username"
              type="text"
              label="Имя пользователя (опционально)"
              placeholder="Ваш ник"
              autoComplete="username"
            />

            <Input
              name="email"
              type="email"
              label="Email"
              placeholder="your@email.com"
              required
              autoComplete="email"
            />

            <Input
              name="password"
              type="password"
              label="Пароль"
              placeholder="Минимум 6 символов"
              required
              minLength={6}
              autoComplete="new-password"
            />

            <Input
              name="confirmPassword"
              type="password"
              label="Подтвердите пароль"
              placeholder="Повторите пароль"
              required
              minLength={6}
              autoComplete="new-password"
            />

            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              isLoading={isLoading}
              disabled={isLoading}
            >
              Создать аккаунт
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-dark-muted">
            Уже есть аккаунт?{" "}
            <Link href="/login" className="text-ovk-400 hover:underline">
              Войти
            </Link>
          </div>

          <div className="mt-4 p-3 rounded-lg bg-ovk-500/10 border border-ovk-500/30 text-sm">
            <p className="text-ovk-400 font-medium mb-1">Бонус новичка!</p>
            <p className="text-dark-muted">
              Вы получите 1 OVK для покупки первого майнера и 6 слотов в офисе.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
