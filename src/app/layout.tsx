import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Alumnx Pulse — Grounded AI Career Concierge & Observability",
  description:
    "WhatsApp-style Knowledge Base AI assistant, Resume Analysis & MCP Job Matching, and Analytics Dashboard for Alumnx AI Labs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
