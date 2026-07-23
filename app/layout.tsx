import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OKF Demo — Project Sentinel",
  description:
    "A working demo of the Open Knowledge Format for AI-native applications.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
