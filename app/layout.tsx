import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Raio-X de Pagamentos · Reborn",
  description:
    "Diagnóstico gratuito de pagamentos para e-commerces. Descubra em 60 segundos onde sua operação está perdendo dinheiro.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className={archivo.variable}>
      <body className="font-sans bg-bg text-white">{children}</body>
    </html>
  );
}
