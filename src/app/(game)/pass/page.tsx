"use client";

import { AuthGate } from "@/components/donate/AuthGate";
import { SeasonPassBoard } from "@/components/donate/SeasonPassBoard";

export default function SeasonPassPage() {
  return (
    <AuthGate>
      <SeasonPassBoard />
    </AuthGate>
  );
}
