"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

interface IOfficeUiContext {
  datacenterOpen: boolean;
  openDatacenter: () => void;
  closeDatacenter: () => void;
  inventoryOpen: boolean;
  openInventory: () => void;
  closeInventory: () => void;
  toggleInventory: () => void;
}

const OfficeUiContext = createContext<IOfficeUiContext | null>(null);

export function OfficeUiProvider({ children }: { children: React.ReactNode }) {
  const [datacenterOpen, setDatacenterOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);

  const openDatacenter = useCallback(() => {
    setInventoryOpen(false);
    setDatacenterOpen(true);
  }, []);
  const closeDatacenter = useCallback(() => setDatacenterOpen(false), []);
  const openInventory = useCallback(() => {
    setDatacenterOpen(false);
    setInventoryOpen(true);
  }, []);
  const closeInventory = useCallback(() => setInventoryOpen(false), []);
  const toggleInventory = useCallback(() => {
    setDatacenterOpen(false);
    setInventoryOpen((v) => !v);
  }, []);

  const value = useMemo(
    () => ({ datacenterOpen, openDatacenter, closeDatacenter, inventoryOpen, openInventory, closeInventory, toggleInventory }),
    [datacenterOpen, openDatacenter, closeDatacenter, inventoryOpen, openInventory, closeInventory, toggleInventory]
  );

  return <OfficeUiContext.Provider value={value}>{children}</OfficeUiContext.Provider>;
}

const NOOP = () => undefined;

export function useOfficeUi(): IOfficeUiContext {
  const ctx = useContext(OfficeUiContext);
  return (
    ctx ?? {
      datacenterOpen: false,
      openDatacenter: NOOP,
      closeDatacenter: NOOP,
      inventoryOpen: false,
      openInventory: NOOP,
      closeInventory: NOOP,
      toggleInventory: NOOP,
    }
  );
}
