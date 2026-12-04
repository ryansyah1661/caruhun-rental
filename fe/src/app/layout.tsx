import Providers from "@/components/providers";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://caruhuntrans.com"),
  title: {
    default: "Caruhun Trans — Rental Mobil Lepas Kunci, Driver & Bandara",
    template: "%s | Caruhun Trans",
  },
  description:
    "Caruhun Trans menyediakan sewa mobil MPV, SUV, City Car, hingga Hiace/Minibus terawat. Melayani Lepas Kunci, Dengan Driver, dan Drop-off Bandara di Jabodetabek & luar kota.",
  openGraph: {
    title: "Caruhun Trans — Solusi Armada Rental Mobil Berkualitas",
    description:
      "Sewa mobil Lepas Kunci, Dengan Driver, & Drop-off Bandara dengan unit terawat dan harga transparan.",
    url: "https://caruhuntrans.com",
    siteName: "Caruhun Trans",
    locale: "id_ID",
    type: "website",
    images: [{ url: "/images/logo.png" }],
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Caruhun Trans",
  },
  icons: {
    icon: "/images/logo.png",
    shortcut: "/images/logo.png",
    apple: "/images/logo.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      translate="no"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased scroll-smooth`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block"
        />
      </head>
      <body suppressHydrationWarning className="m-0 p-0 min-h-full w-full bg-surface text-on-surface overflow-x-hidden">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
