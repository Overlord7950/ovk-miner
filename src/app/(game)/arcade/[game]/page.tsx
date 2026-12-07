"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import { ArcadeRunner } from "@/components/arcade/ArcadeRunner";
import { isArcadeGameKey } from "@/lib/game/arcade";
import { Loader2 } from "lucide-react";

export default function ArcadeGamePage() {
  const params = useParams<{ game: string }>();
  const router = useRouter();
  const { user, isLoading } = useGame();
  const gameKey = params?.game ?? "";

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  useEffect(() => {
    if (gameKey && !isArcadeGameKey(gameKey)) router.replace("/arcade");
  }, [gameKey, router]);

  if (isLoading || !user || !isArcadeGameKey(gameKey)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-px-green" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-3 md:px-4 py-4 md:py-6">
      <ArcadeRunner gameKey={gameKey} />
    </div>
  );
}
