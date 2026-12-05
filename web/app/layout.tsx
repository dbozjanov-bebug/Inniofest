import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/Shell";
import { AppProvider } from "@/lib/app-context";

export const metadata: Metadata = {
  title: "Qorgau AI — Сначала проверь. Потом доверяй.",
  description: "Qorgau AI помогает распознавать цифровое мошенничество: проверьте сообщение, ссылку или скриншот и узнайте, почему это опасно. Қазақша, русский, English.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#176b50", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <AppProvider>
          <Shell>{children}</Shell>
        </AppProvider>
      </body>
    </html>
  );
}
