"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  checkAdminAccess,
  getPlayers,
  getAdminUserId,
  updatePlayerBalance,
  updatePlayerSlots,
  banPlayer,
  unbanPlayer,
  adminLogout,
  getMusicConfig,
  updateMusicConfig,
} from "@/actions/admin";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AdminContentCreator } from "@/components/admin/AdminContentCreator";
import { AdminGameTools } from "@/components/admin/AdminGameTools";
import { AdminPlayerTools } from "@/components/admin/AdminPlayerTools";
import { AdminSecurityLog } from "@/components/admin/AdminSecurityLog";
import { AdminPromoCodes } from "@/components/admin/donate/AdminPromoCodes";
import { AdminPackages } from "@/components/admin/donate/AdminPackages";
import { AdminSeasonPass } from "@/components/admin/donate/AdminSeasonPass";
import { AdminLeaderboardAwards } from "@/components/admin/AdminLeaderboardAwards";
import { AdminSocialMissions } from "@/components/admin/AdminSocialMissions";
import { AdminLootBoxes } from "@/components/admin/donate/AdminLootBoxes";
import { AdminPlayerDonate } from "@/components/admin/donate/AdminPlayerDonate";
import { cn } from "@/lib/utils";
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
  Ban,
  CheckCircle,
  Eye,
  AlertTriangle,
  Music,
  Link as LinkIcon,
  Ticket,
  Gift,
  Box,
  Sparkles,
  Settings,
  ShieldAlert,
  Share2,
} from "lucide-react";

type TAdminTab = "players" | "promo" | "season" | "social" | "boxes" | "content" | "game" | "security";

const ADMIN_TABS: { key: TAdminTab; label: string; icon: typeof Users }[] = [
  { key: "players", label: "Игроки", icon: Users },
  { key: "promo", label: "Промокоды и донат", icon: Gift },
  { key: "season", label: "Сезонный пропуск", icon: Ticket },
  { key: "social", label: "Социальные миссии", icon: Share2 },
  { key: "boxes", label: "Кейсы и пакеты", icon: Box },
  { key: "content", label: "Контент", icon: Sparkles },
  { key: "game", label: "Игра и музыка", icon: Settings },
  { key: "security", label: "Безопасность", icon: ShieldAlert },
];

function isAdminTab(value: string): value is TAdminTab {
  return ADMIN_TABS.some((t) => t.key === value);
}

interface Player {
  id: string;
  username: string | null;
  balance_ovk: number;
  office_slots: number;
  role: string;
  is_banned: boolean;
  banned_at: string | null;
  ban_reason: string | null;
  created_at: string;
  updated_at: string;
  player_level?: number | null;
  exp?: number | null;
  parts?: number | null;
  prestige_level?: number | null;
  cooling_level?: number | null;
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
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [banReason, setBanReason] = useState("");
  const [adminId, setAdminId] = useState<string | null>(null);
  const [musicPreset, setMusicPreset] = useState("chiptune1");
  const [musicCustomUrl, setMusicCustomUrl] = useState("");
  const [musicSaving, setMusicSaving] = useState(false);
  const [musicError, setMusicError] = useState("");
  const [musicSuccess, setMusicSuccess] = useState("");
  const [tab, setTab] = useState<TAdminTab>("players");

  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (isAdminTab(hash)) setTab(hash);
  }, []);

  const selectTab = (next: TAdminTab) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  };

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
        getAdminUserId().then(setAdminId);
        getMusicConfig()
          .then((config) => {
            if (config) {
              setMusicPreset(config.preset);
              setMusicCustomUrl(config.customUrl);
              if (config.error) setMusicError(config.error);
            }
          })
          .catch(() => setMusicError("Failed to load music config"));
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

  async function handleBan() {
    if (!selectedPlayer) return;
    setSaving(true);
    const result = await banPlayer(selectedPlayer.id, banReason || undefined);
    setSaving(false);
    if (!result.success) {
      setError(result.error || "Failed to ban");
      return;
    }
    setBanReason("");
    setSelectedPlayer(null);
    loadPlayers();
  }

  async function handleUnban() {
    if (!selectedPlayer) return;
    setSaving(true);
    const result = await unbanPlayer(selectedPlayer.id);
    setSaving(false);
    if (!result.success) {
      setError(result.error || "Failed to unban");
      return;
    }
    setSelectedPlayer(null);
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

  async function handleSaveMusic() {
    setMusicSaving(true);
    setMusicError("");
    setMusicSuccess("");

    try {
      const result = await updateMusicConfig(musicPreset, musicCustomUrl);

      if (!result.success) {
        setMusicError(result.error || "Failed to save music config");
        return;
      }

      if (result.config) {
        setMusicPreset(result.config.preset);
        setMusicCustomUrl(result.config.customUrl);
      }
      setMusicSuccess("Music config saved");
    } catch {
      setMusicError("Network or server error while saving music config");
    } finally {
      setMusicSaving(false);
    }
  }

  if (loading && players.length === 0) {
    return (
      <div className="min-h-screen adm-shell flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen adm-shell">
      <header className="px-header">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="px-icon" style={{ "--px-icon": "var(--px-yellow-dk)" } as React.CSSProperties}>
              <Shield className="w-5 h-5" />
            </span>
            <div>
              <h1 className="px-title text-[12px]">Admin Panel</h1>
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
        <nav className="adm-nav" aria-label="Разделы админ-панели">
          {ADMIN_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                className={cn("px-tab", tab === t.key && "px-tab-active")}
                aria-current={tab === t.key ? "page" : undefined}
                onClick={() => selectTab(t.key)}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </nav>

        {tab === "promo" && (
          <section className="mb-8 px-panel p-3 md:p-6">
            <h2 className="px-title text-[10px] mb-1">Промокоды и донат</h2>
            <p className="text-xs text-gray-400 mb-4">
              Промокод — единственный способ получить Gems, VIP, VIP-пропуск и наборы. Внешние платёжные шлюзы отключены.
            </p>
            <AdminPromoCodes />
          </section>
        )}
        {tab === "season" && (
          <section className="mb-8 px-panel p-3 md:p-6">
            <h2 className="px-title text-[10px] mb-4">Сезонный пропуск</h2>
            <AdminSeasonPass />
            <div className="mt-6">
              <AdminLeaderboardAwards />
            </div>
          </section>
        )}
        {tab === "social" && (
          <section className="mb-8 px-panel p-3 md:p-6">
            <AdminSocialMissions />
          </section>
        )}
        {tab === "boxes" && (
          <section className="mb-8 px-panel p-6 space-y-8">
            <h2 className="px-title text-[10px]">Кейсы и пакеты</h2>
            <AdminLootBoxes />
            <AdminPackages />
          </section>
        )}
        {tab === "content" && <AdminContentCreator />}
        {tab === "security" && <AdminSecurityLog />}

        {tab === "game" && (
        <>
        <AdminGameTools />

        <div className="mb-8 px-panel p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-pink-500/20 rounded-lg">
              <Music className="w-5 h-5 text-pink-400" />
            </div>
            <h2 className="px-title text-[10px]">Music Configuration</h2>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-2">Preset</label>
              <select
                value={musicPreset}
                onChange={(e) => {
                  setMusicPreset(e.target.value);
                  setMusicSuccess("");
                }}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white focus:border-pink-500 focus:outline-none"
              >
                <option value="chiptune1">Chiptune 1</option>
                <option value="chiptune2">Chiptune 2</option>
                <option value="ambient">Ambient</option>
                <option value="arcade">Arcade</option>
                <option value="custom">Custom URL</option>
              </select>
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">
                <span className="flex items-center gap-1">
                  <LinkIcon className="w-3 h-3" />
                  Custom Audio URL
                </span>
              </label>
              <Input
                type="url"
                value={musicCustomUrl}
                onChange={(e) => {
                  setMusicCustomUrl(e.target.value);
                  setMusicSuccess("");
                }}
                placeholder="https://example.com/audio.mp3"
                className="bg-gray-900 border-gray-700"
                disabled={musicPreset !== "custom"}
              />
            </div>
          </div>

          {musicError && (
            <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
              {musicError}
            </div>
          )}

          {musicSuccess && !musicError && (
            <div className="mt-4 p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400 text-sm">
              {musicSuccess}
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <Button
              onClick={handleSaveMusic}
              disabled={musicSaving}
              className="flex items-center gap-2"
            >
              {musicSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Music Config
            </Button>
          </div>
        </div>
        </>
        )}

        {tab === "players" && (
        <>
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

        <div className="px-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-900/50">
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Player
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Status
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
                    Actions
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
                      {player.is_banned ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-red-500/20 text-red-400">
                          <Ban className="w-3 h-3" />
                          Banned
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-green-500/20 text-green-400">
                          <CheckCircle className="w-3 h-3" />
                          Active
                        </span>
                      )}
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
                    <td className="px-4 py-4">
                      <button
                        onClick={() => setSelectedPlayer(player)}
                        className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
                        title="View details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {players.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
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
        </>
        )}
      </main>

      {selectedPlayer && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="px-panel w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-700 flex items-center justify-between">
              <h2 className="px-title text-[11px]">Player Details</h2>
              <button
                onClick={() => {
                  setSelectedPlayer(null);
                  setBanReason("");
                  setError("");
                }}
                className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-gray-500 uppercase mb-1">Username</div>
                  <div className="text-white font-medium">{selectedPlayer.username || "Anonymous"}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 uppercase mb-1">Role</div>
                  <span
                    className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                      selectedPlayer.role === "admin"
                        ? "bg-amber-500/20 text-amber-400"
                        : "bg-gray-600/50 text-gray-400"
                    }`}
                  >
                    {selectedPlayer.role}
                  </span>
                </div>
              </div>

              <div>
                <div className="text-xs text-gray-500 uppercase mb-1">User ID</div>
                <div className="text-white font-mono text-sm bg-gray-900/50 p-2 rounded break-all">
                  {selectedPlayer.id}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-gray-500 uppercase mb-1">Balance</div>
                  <div className="text-amber-400 font-medium">{formatBalance(selectedPlayer.balance_ovk)} OVK</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 uppercase mb-1">Slots</div>
                  <div className="text-blue-400 font-medium">{selectedPlayer.office_slots}</div>
                </div>
              </div>

              <div>
                <div className="text-xs text-gray-500 uppercase mb-1">Registered</div>
                <div className="text-white">{formatDate(selectedPlayer.created_at)}</div>
              </div>

              <div className="border-t border-gray-700 pt-4">
                <div className="text-xs text-gray-500 uppercase mb-2">Ban Status</div>
                {selectedPlayer.is_banned ? (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-red-400 font-medium mb-2">
                      <Ban className="w-4 h-4" />
                      Banned
                    </div>
                    {selectedPlayer.banned_at && (
                      <div className="text-sm text-gray-400 mb-1">
                        Since: {formatDate(selectedPlayer.banned_at)}
                      </div>
                    )}
                    {selectedPlayer.ban_reason && (
                      <div className="text-sm text-gray-400">
                        Reason: {selectedPlayer.ban_reason}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-green-400">
                    <CheckCircle className="w-4 h-4" />
                    Active
                  </div>
                )}
              </div>

              <AdminPlayerTools
                key={selectedPlayer.id}
                playerId={selectedPlayer.id}
                level={selectedPlayer.player_level}
                exp={selectedPlayer.exp}
                parts={selectedPlayer.parts}
                prestige={selectedPlayer.prestige_level}
                cooling={selectedPlayer.cooling_level}
                onChanged={() => void loadPlayers()}
              />

              <AdminPlayerDonate key={`donate-${selectedPlayer.id}`} playerId={selectedPlayer.id} />

              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                  {error}
                </div>
              )}

              {selectedPlayer.id !== adminId && selectedPlayer.role !== "admin" && (
                <div className="border-t border-gray-700 pt-4">
                  {selectedPlayer.is_banned ? (
                    <Button
                      onClick={handleUnban}
                      disabled={saving}
                      className="w-full bg-green-600 hover:bg-green-500"
                    >
                      {saving ? (
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      ) : (
                        <CheckCircle className="w-4 h-4 mr-2" />
                      )}
                      Unban Player
                    </Button>
                  ) : (
                    <div className="space-y-3">
                      <Input
                        type="text"
                        value={banReason}
                        onChange={(e) => setBanReason(e.target.value)}
                        placeholder="Ban reason (optional)"
                        className="bg-gray-900 border-gray-600"
                      />
                      <Button
                        onClick={handleBan}
                        disabled={saving}
                        variant="danger"
                        className="w-full"
                      >
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                          <Ban className="w-4 h-4 mr-2" />
                        )}
                        Ban Player
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {selectedPlayer.id === adminId && (
                <div className="flex items-center gap-2 text-amber-400 text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  This is your account
                </div>
              )}

              {selectedPlayer.role === "admin" && selectedPlayer.id !== adminId && (
                <div className="flex items-center gap-2 text-amber-400 text-sm">
                  <Shield className="w-4 h-4" />
                  Cannot ban admins
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
