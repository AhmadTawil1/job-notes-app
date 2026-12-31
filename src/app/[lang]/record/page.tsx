import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Recorder } from "@/components/recorder";
import { DICT } from "@/lib/i18n";
import { isLang } from "@/lib/types";

export default async function RecordPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <div className="screen">
      <Header lang={lang} path="/record" />
      <div className="wrap back-row">
        <Link className="back" href={`/${lang}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 12H4M11 5l-7 7 7 7" />
          </svg>
          {DICT[lang].back}
        </Link>
      </div>
      <Recorder lang={lang} />
    </div>
  );
}
