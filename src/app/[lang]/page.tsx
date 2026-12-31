import Link from "next/link";
import { notFound } from "next/navigation";
import { Dots } from "@/components/dots";
import { Header } from "@/components/header";
import { MicIcon } from "@/components/mic-icon";
import { Noise } from "@/components/noise";
import { Stage } from "@/components/stage";
import { DICT } from "@/lib/i18n";
import { isLang } from "@/lib/types";

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = DICT[lang];
  return (
    <>
      <Header lang={lang} path="" />
      <main>
        <section className="wrap hero">
          <div className="hero-top">
            <div className="hero-text">
              <h1>{t.h1}</h1>
              <p className="lead">{t.lead}</p>
            </div>
            <Link className="pill pill-light" href={`/${lang}/record`}>
              <MicIcon className="mic-small" />
              {t.tryIt}
            </Link>
          </div>
          <Stage lang={lang} />
        </section>
        <Noise lang={lang} />
        <Dots lang={lang} />
      </main>
      <footer className="wrap end">
        <div className="end-text">
          <h2>{t.endH}</h2>
          <p>{t.endP}</p>
        </div>
        <a className="pill pill-line" href="https://prooflineai.dev">
          {t.talk}
        </a>
      </footer>
    </>
  );
}
