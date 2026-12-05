"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  checkAdminAccess,
  getPlayers,
  updatePlayerBalance,
  updatePlayerSlots,
  adminLogout,
} from "@/actions/admin";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Shield,
  Users,
  LogOut,
  Search,
  ChevronLeft,
  ChevronRight,
  Coins,
  Grid3X3,
  Save,
  X,
  Loader2,
} from "lucide-react";

interface Player {
  id: string;
  username: string | null;
  balance_ovk: number;
  office_slots: number;
  role: string;
  created_at: string;
  updated_at: string;
}

interface EditState {
  playerId: string;
  field: "balance" | "slots";
  value: string;
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<Player[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [editState, setEditState] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getPlayers(page, search);
      setPlayers(result.players);
      setTotalPages(result.totalPages);
      setTotal(result.total);
    } catch {
      setError("Failed to load players");
    }
    setLoading(false);
  }, [page, search]);

  useEffect(() => {
    checkAdminAccess().then((hasAccess) => {
      if (!hasAccess) {
        router.push("/admin/login");
      } else {
        loadPlayers();
      }
    });
  }, [router, loadPlayers]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  }

  function startEdit(playerId: string, field: "balance" | "slots", currentValue: number) {
    setEditState({
      playerId,
      field,
      value: String(currentValue),
    });
    setError("");
  }

  function cancelEdit() {
    setEditState(null);
    setError("");
  }

  async function saveEdit() {
    if (!editState) return;

    setSaving(true);
    setError("");

    const numValue = parseFloat(editState.value);
    if (isNaN(numValue)) {
      setError("Invalid number");
      setSaving(false);
      return;
    }

    let result;
    if (editState.field === "balance") {
      result = await updatePlayerBalance(editState.playerId, numValue);
    } else {
      result = await updatePlayerSlots(editState.playerId, Math.floor(numValue));
    }

    setSaving(false);

    if (!result.success) {
      setError(result.error || "Failed to save");
      return;
    }

    setEditState(null);
    loadPlayers();
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatBalance(balance: number) {
    if (balance >= 1000000) {
      return (balance / 1000000).toFixed(2) + "M";
    }
    if (balance >= 1000) {
      return (balance / 1000).toFixed(2) + "K";
    }
    return balance.toFixed(2);
  }

  if (loading && players.length === 0) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900">
      <header className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 rounded-lg">
              <Shield className="w-6 h-6 text-amber-500" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Admin Panel</h1>
              <p className="text-sm text-gray-400">OVK Miner</p>
            </div>
          </div>

          <form action={adminLogout}>
            <Button
              type="submit"
              variant="secondary"
              className="flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </Button>
          </form>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <div className="flex items-center gap-4 mb-4">
            <div className="flex items-center gap-2 text-gray-300">
              <Users className="w-5 h-5" />
              <span className="font-medium">Players</span>
              <span className="text-gray-500">({total})</span>
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by username or ID..."
                className="pl-10 bg-gray-800 border-gray-700"
              />
            </div>
            <Button type="submit" variant="secondary">
              Search
            </Button>
            {search && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setSearchInput("");
                  setPage(1);
                }}
              >
                Clear
              </Button>
            )}
          </form>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
            {error}
          </div>
        )}

        <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-900/50">
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Player
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Balance
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Slots
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Registered
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-700">
                {players.map((player) => (
                  <tr key={player.id} className="hover:bg-gray-700/30">
                    <td className="px-4 py-4">
                      <div>
                        <div className="font-medium text-white">
                          {player.username || "Anonymous"}
                        </div>
                        <div className="text-xs text-gray-500 font-mono">
                          {player.id.slice(0, 8)}...
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      {editState?.playerId === player.id && editState.field === "balance" ? (
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            step="0.01"
                            value={editState.value}
                            onChange={(e) =>
                              setEditState({ ...editState, value: e.target.value })
                            }
                            className="w-32 bg-gray-900 border-gray-600 text-sm"
                            autoFocus
                          />
                          <button
                            onClick={saveEdit}
                            disabled={saving}
                            className="p-1 text-green-400 hover:text-green-300"
                          >
                            <Save className="w-4 h-4" />
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="p-1 text-gray-400 hover:text-gray-300"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => startEdit(player.id, "balance", player.balance_ovk)}
                          className="flex items-center gap-2 text-amber-400 hover:text-amber-300 transition-colors"
                        >
                          <Coins className="w-4 h-4" />
                          {formatBalance(player.balance_ovk)} OVK
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {editState?.playerId === player.id && editState.field === "slots" ? (
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min="1"
                            max="100"
                            value={editState.value}
                            onChange={(e) =>
                              setEditState({ ...editState, value: e.target.value })
                            }
                            className="w-20 bg-gray-900 border-gray-600 text-sm"
                            autoFocus
                          />
                          <button
                            onClick={saveEdit}
                            disabled={saving}
                            className="p-1 text-green-400 hover:text-green-300"
                          >
                            <Save className="w-4 h-4" />
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="p-1 text-gray-400 hover:text-gray-300"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => startEdit(player.id, "slots", player.office_slots)}
                          className="flex items-center gap-2 text-blue-400 hover:text-blue-300 transition-colors"
                        >
                          <Grid3X3 className="w-4 h-4" />
                          {player.office_slots}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                          player.role === "admin"
                            ? "bg-amber-500/20 text-amber-400"
                            : "bg-gray-600/50 text-gray-400"
                        }`}
                      >
                        {player.role}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-400">
                      {formatDate(player.created_at)}
                    </td>
                  </tr>
                ))}
                {players.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                      No players found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-3 bg-gray-900/30 border-t border-gray-700 flex items-center justify-between">
              <div className="text-sm text-gray-400">
                Page {page} of {totalPages}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
