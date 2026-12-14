import { serializeJsonLd } from "@/utils/jsonLd";
import { siteConfig } from "@/lib/config";
import { getCompanyInfo } from "@/data/company";
import type { Product } from "@/data/products";
import type { Service } from "@/data/services";
import type { FAQItem } from "@/data/faq";

export async function OrganizationSchema() {
  const companyInfo = await getCompanyInfo();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: companyInfo.legalName,
    alternateName: companyInfo.nameEn,
    url: siteConfig.url,
    logo: `${siteConfig.url}/logo.jpg`,
    image: `${siteConfig.url}/images/og-image.jpg`,
    description: companyInfo.description,
    address: {
      "@type": "PostalAddress",
      streetAddress: "ж.к. Овча купел",
      addressLocality: "София",
      addressCountry: "BG",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: companyInfo.mapCoordinates.lat,
      longitude: companyInfo.mapCoordinates.lng,
    },
    telephone: companyInfo.contact.phone,
    email: companyInfo.contact.email,
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "09:00",
      closes: "18:00",
    },
    sameAs: [...companyInfo.social.facebook, companyInfo.social.youtube, companyInfo.social.instagram],
    priceRange: "$$",
    areaServed: {
      "@type": "Country",
      name: "Bulgaria",
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}

function absoluteUrl(src: string): string {
  return /^https?:\/\//.test(src) ? src : `${siteConfig.url}${src}`;
}

/** Parses free-text prices like "1 250,50 €" or "640 EUR" into a number; null if none. */
function parsePrice(text?: string): string | null {
  if (!text) return null;
  const match = /\d[\d\s.,]*/.exec(text);
  if (!match) return null;
  let num = match[0].replace(/\s/g, "");
  if (num.includes(",")) num = num.replace(/\./g, "").replace(",", ".");
  const value = Number.parseFloat(num);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value.toFixed(2);
}

function schemaAvailability(availability: Product["availability"]): string {
  if (availability === "in-stock") return "https://schema.org/InStock";
  // Google does not accept MadeToOrder; BackOrder = can be ordered now, ships later.
  return "https://schema.org/BackOrder";
}

/** Bulgaria only; unused items can be returned within 14 days by courier, return shipping paid by the customer. */
const MERCHANT_RETURN_POLICY = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "BG",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: 14,
  returnMethod: "https://schema.org/ReturnByMail",
  returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
  itemCondition: "https://schema.org/NewCondition",
};

export async function ProductSchema({ product }: { product: Product }) {
  const companyInfo = await getCompanyInfo();
  const url = `${siteConfig.url}/produkti/${product.slug}`;
  // Only real image files: the gallery may also hold YouTube embeds or links.
  const images = [product.image, ...product.images]
    .filter((src) => src && !/<iframe|youtube\.com|youtu\.be/i.test(src))
    .map((src) => absoluteUrl(src.trim()))
    .filter((src) => URL.canParse(src));
  const price = parsePrice(product.price);
  // Google requires offers, reviews or a rating on Product markup; a product
  // without a price ("по запитване") would only produce an error.
  if (!price) return null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.nameBg,
    description: product.descriptionBg,
    image: [...new Set(images)],
    brand: {
      "@type": "Brand",
      name: "МАСТЕРТРАФ",
    },
    manufacturer: {
      "@type": "Organization",
      name: companyInfo.legalName,
    },
    // Offers only when the product has a real price; "0" would tell Google it is free.
    ...(price && {
      offers: {
        "@type": "Offer",
        availability: schemaAvailability(product.availability),
        priceCurrency: "EUR",
        price,
        url,
        shippingDetails: {
          "@type": "OfferShippingDetails",
          shippingDestination: { "@type": "DefinedRegion", addressCountry: "BG" },
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            // Days to make the product after the order (only when set in the admin)
            ...(product.leadTimeDays && {
              handlingTime: {
                "@type": "QuantitativeValue",
                minValue: 0,
                maxValue: product.leadTimeDays,
                unitCode: "DAY",
              },
            }),
            // Econt / Speedy: next day within Bulgaria
            transitTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: 1, unitCode: "DAY" },
          },
        },
        hasMerchantReturnPolicy: MERCHANT_RETURN_POLICY,
        seller: {
          "@type": "Organization",
          name: companyInfo.legalName,
        },
      },
    }),
    url,
    countryOfOrigin: {
      "@type": "Country",
      name: "Bulgaria",
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}

export function FAQSchema({ items }: { items: FAQItem[] }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.questionBg,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answerBg,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}

export async function WebPageSchema({
  title,
  description,
  url,
}: {
  title: string;
  description: string;
  url: string;
}) {
  const companyInfo = await getCompanyInfo();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    description,
    url: `${siteConfig.url}${url}`,
    isPartOf: {
      "@type": "WebSite",
      name: siteConfig.name,
      url: siteConfig.url,
    },
    publisher: {
      "@type": "Organization",
      name: companyInfo.legalName,
    },
    inLanguage: "bg",
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}

export async function ServiceSchema({ service }: { service: Service }) {
  const companyInfo = await getCompanyInfo();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.titleBg,
    description: service.descriptionBg,
    url: `${siteConfig.url}/uslugi/${service.slug}`,
    provider: {
      "@type": "Organization",
      name: companyInfo.legalName,
      url: siteConfig.url,
      telephone: companyInfo.contact.phone,
      email: companyInfo.contact.email,
    },
    areaServed: {
      "@type": "Country",
      name: "Bulgaria",
    },
    serviceType: "Specialized equipment repair and maintenance",
    availableLanguage: ["bg", "en"],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}

export async function ContactPageSchema() {
  const companyInfo = await getCompanyInfo();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    name: "Контакти – МАСТЕРТРАФ",
    url: `${siteConfig.url}/kontakti`,
    mainEntity: {
      "@type": "LocalBusiness",
      name: companyInfo.legalName,
      url: siteConfig.url,
      telephone: companyInfo.contact.phone,
      email: companyInfo.contact.email,
      address: {
        "@type": "PostalAddress",
        streetAddress: "ж.к. Овча купел",
        addressLocality: "София",
        addressCountry: "BG",
      },
      openingHoursSpecification: {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        opens: "09:00",
        closes: "18:00",
      },
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}
