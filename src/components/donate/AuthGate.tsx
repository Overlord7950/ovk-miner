"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useGame } from "@/context/GameContext";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useGame();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-px-cyan" />
      </div>
    );
  }
  return <>{children}</>;
}
