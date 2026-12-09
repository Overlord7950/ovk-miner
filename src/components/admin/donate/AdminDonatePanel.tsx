"use client";

import { useState } from "react";
import { Box, CreditCard, Gift, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminPayments } from "./AdminPayments";
import { AdminPackages } from "./AdminPackages";
import { AdminSeasonPass } from "./AdminSeasonPass";
import { AdminLootBoxes } from "./AdminLootBoxes";

type TSection = "payments" | "packages" | "season" | "boxes";

const SECTIONS: { key: TSection; label: string; icon: typeof Box }[] = [
  { key: "payments", label: "Платёжные шлюзы и Заказы", icon: CreditCard },
  { key: "packages", label: "Донат-пакеты и Промокоды", icon: Gift },
  { key: "season", label: "Сезонный пропуск", icon: Ticket },
  { key: "boxes", label: "Кейсы", icon: Box },
];

export function AdminDonatePanel() {
  const [section, setSection] = useState<TSection>("payments");

  return (
    <div className="mb-8 px-panel p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 bg-cyan-500/20 rounded-lg">
          <CreditCard className="w-5 h-5 text-cyan-400" />
        </div>
        <h2 className="px-title text-[10px]">Донат и монетизация</h2>
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <button key={s.key} type="button" className={cn("px-tab", section === s.key && "px-tab-active")} onClick={() => setSection(s.key)}>
              <Icon className="w-4 h-4" />
              {s.label}
            </button>
          );
        })}
      </div>
      {section === "payments" && <AdminPayments />}
      {section === "packages" && <AdminPackages />}
      {section === "season" && <AdminSeasonPass />}
      {section === "boxes" && <AdminLootBoxes />}
    </div>
  );
}
