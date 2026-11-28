import type { Metadata } from "next";
import { ThemeProvider, ThemeScript } from "@repo/ui/theme";
import { firaCode, jakarta } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Intervue AI — AI interviews that show their work",
  description:
    "An AI interviewer asks your questions, two models score every answer against your rubric, and your team makes the decision with the evidence in front of them.",
  openGraph: {
    title: "Intervue AI — AI interviews that show their work",
    description: "AI-led interviews with transparent, two-model scoring. People make the decisions.",
    images: [{ url: "/product/review.webp", width: 1440, height: 900 }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${firaCode.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-dvh">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
