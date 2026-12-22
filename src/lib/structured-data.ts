// JSON-LD that several pages share.
import type { Locale } from "@/i18n/locales";

const SITE = "https://aoe2guide.com";

/** The publisher of the site. Other blocks point to it by its `@id`. */
export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE}/#organization`,
  name: "AOE2 Guide",
  url: `${SITE}/`,
  // 180×180. favicon.png (32×32) is below the 112px that Google asks for.
  logo: { "@type": "ImageObject", url: `${SITE}/apple-touch-icon.png`, width: 180, height: 180 },
  sameAs: ["https://github.com/themkdemiiir/aoe2-guide"],
};

interface Text {
  title: string;
  description: string;
  published?: string;
  updated?: string;
}
export const articleLd = ({ title, description, published, updated }: Text, lang: Locale) => ({
  "@context": "https://schema.org",
  "@type": "Article",
  headline: title,
  description,
  inLanguage: lang,
  ...(published && { datePublished: published }),
  ...(updated && { dateModified: updated }),
  author: { "@id": ORGANIZATION["@id"], "@type": "Organization", name: ORGANIZATION.name },
  publisher: { "@id": ORGANIZATION["@id"], "@type": "Organization", name: ORGANIZATION.name },
});
