import Link from "next/link";
import { DICT } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

const NAMES: [Lang, string][] = [["ar", "عربي"], ["he", "עברית"], ["en", "EN"]];

export function Header({ lang, path }: { lang: Lang; path: string }) {
  const t = DICT[lang];
  return (
    <header className="wrap header">
      <Link className="brand" href={`/${lang}`} aria-label={`Proofline Job Notes, ${t.home}`}>
        <img src="/proofline-logo-white.svg" alt="" width={148} height={34} />
        <span lang="en" dir="ltr">Job Notes</span>
      </Link>
      <nav aria-label={t.language}>
        {NAMES.map(([code, name]) => (
          <Link key={code} href={`/${code}${path}`} lang={code} hrefLang={code} aria-current={code === lang ? "page" : undefined}>
            {name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
