import { GameProvider } from "@/context/GameContext";
import { ProgressProvider } from "@/context/ProgressContext";
import { ClaimToasts } from "@/components/progress/ClaimToasts";
import { BufferFullAlert } from "@/components/office/BufferFullAlert";
import { SettingsProvider } from "@/context/SettingsContext";
import { MusicProvider } from "@/context/MusicContext";
import { Header } from "@/components/layout/Header";
import { MobileNav } from "@/components/layout/MobileNav";
import { SettingsModal } from "@/components/ui/SettingsModal";
import { OfficeUiProvider } from "@/context/OfficeUiContext";
import { DatacenterModal } from "@/components/office/DatacenterModal";
import { VipAutoCollect } from "@/components/donate/VipAutoCollect";

export default function GameLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SettingsProvider>
      <MusicProvider>
        <GameProvider>
          <ProgressProvider>
            <OfficeUiProvider>
            <div className="min-h-screen flex flex-col">
              <Header />
              <main className="flex-1 pb-20 md:pb-0">{children}</main>
              <MobileNav />
            </div>
            <ClaimToasts />
            <BufferFullAlert />
            <SettingsModal />
            <DatacenterModal />
            <VipAutoCollect />
            </OfficeUiProvider>
          </ProgressProvider>
        </GameProvider>
      </MusicProvider>
    </SettingsProvider>
  );
}
