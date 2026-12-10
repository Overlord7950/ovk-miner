"use client";

import { AuthGate } from "@/components/donate/AuthGate";
import { MarketBoard } from "@/components/market/MarketBoard";

export default function MarketPage() {
  return (
    <AuthGate>
      <MarketBoard />
    </AuthGate>
  );
}
