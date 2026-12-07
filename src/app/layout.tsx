import type { Metadata, Viewport } from "next";
import { Inter, Press_Start_2P } from "next/font/google";
import "./globals.css";
import "./pixel-ui.css";
import "./night-cycle.css";

const inter = Inter({ subsets: ["latin", "cyrillic"] });

// Pixel font for HUD, headings and buttons (RollerCoin-style UI)
const pixelFont = Press_Start_2P({
  weight: "400",
  subsets: ["latin", "cyrillic"],
  variable: "--font-pixel",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OVK Miner - Симулятор майнинг-офиса",
  description: "Кроссплатформенная игра-симулятор майнинга. Собирай майнеры, зарабатывай OVK!",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "OVK Miner",
  },
};

export const viewport: Viewport = {
  themeColor: "#161827",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <head>
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
      </head>
      <body className={`${inter.className} ${pixelFont.variable}`}>
        {children}
      </body>
    </html>
  );
}
