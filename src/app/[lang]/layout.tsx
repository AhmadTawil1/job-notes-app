import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "@fontsource/tajawal/400.css";
import "@fontsource/tajawal/500.css";
import "@fontsource/tajawal/700.css";
import "@fontsource/tajawal/800.css";
import "@fontsource/assistant/400.css";
import "@fontsource/assistant/600.css";
import "@fontsource/assistant/700.css";
import "@fontsource/assistant/800.css";
import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/500.css";
import "@fontsource/inter-tight/700.css";
import "../globals.css";
import { DICT } from "@/lib/i18n";
import { isLang, LANGS } from "@/lib/types";

type Props = { children: React.ReactNode; params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export const viewport: Viewport = { themeColor: "#061826" };

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = DICT[lang];
  return {
    metadataBase: site ? new URL(`https://${site}`) : undefined,
    title: t.metaTitle,
    description: t.metaText,
    alternates: { languages: { ar: "/ar", he: "/he", en: "/en" } },
    openGraph: { title: t.metaTitle, description: t.metaText, siteName: "Proofline", type: "website" },
  };
}

export default async function Layout({ children, params }: Props) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang} dir={DICT[lang].dir}>
      <body>{children}</body>
    </html>
  );
}
