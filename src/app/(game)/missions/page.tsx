"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { MissionsBoard } from "@/components/progress/MissionsBoard";

export default function MissionsPage() {
  const { user, isLoading } = useGame();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-px-green" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-2 md:px-4 py-4 md:py-6 max-w-4xl">
      <MissionsBoard />
    </div>
  );
}
