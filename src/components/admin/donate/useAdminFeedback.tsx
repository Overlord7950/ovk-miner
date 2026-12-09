"use client";

import { useCallback, useState } from "react";
import type { IAdminDonateResult } from "@/actions/admin-donate";

export function useAdminFeedback() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const run = useCallback(async (action: () => Promise<IAdminDonateResult>, after?: () => unknown) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await action();
      if (!result.success) {
        setError(result.error ?? "Ошибка");
        return false;
      }
      setMessage(result.message ?? "Готово");
      await after?.();
      return true;
    } catch {
      setError("Ошибка соединения");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const Feedback = useCallback(
    () => (
      <>
        {error && <div className="p-2 bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>}
        {message && !error && <div className="p-2 bg-green-500/10 border border-green-500/30 text-green-400 text-sm">{message}</div>}
      </>
    ),
    [error, message]
  );

  return { busy, run, Feedback };
}
