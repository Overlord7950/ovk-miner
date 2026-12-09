"use client";

import { AuthGate } from "@/components/donate/AuthGate";
import { DonateBoard } from "@/components/donate/DonateBoard";

export default function DonatePage() {
  return (
    <AuthGate>
      <DonateBoard />
    </AuthGate>
  );
}
