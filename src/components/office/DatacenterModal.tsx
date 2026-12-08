"use client";

import { useEffect } from "react";
import { useGame } from "@/context/GameContext";
import { useOfficeUi } from "@/context/OfficeUiContext";
import { OfficeSystemsPanel } from "@/components/office/OfficeSystemsPanel";

export function DatacenterModal() {
  const { user, profile } = useGame();
  const { datacenterOpen, closeDatacenter } = useOfficeUi();

  useEffect(() => {
    if (!datacenterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDatacenter();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [datacenterOpen, closeDatacenter]);

  if (!datacenterOpen || !user || !profile) return null;

  return (
    <div className="px-modal-backdrop dc-modal-backdrop" onClick={closeDatacenter} role="dialog" aria-modal="true" aria-label="Управление дата-центром">
      <div className="dc-modal" onClick={(e) => e.stopPropagation()}>
        <OfficeSystemsPanel onClose={closeDatacenter} />
      </div>
    </div>
  );
}
