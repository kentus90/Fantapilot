import type { Metadata, Viewport } from "next";
import "./globals.css";
import { FantaProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "FantaPilot — assistente d'asta",
  description: "Prezzi live, tetto di spesa e mosse degli avversari durante l'asta.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // l'asta si segue con una mano sola: niente zoom accidentali sui numeri
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#0f141a",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body>
        <FantaProvider>{children}</FantaProvider>
      </body>
    </html>
  );
}
