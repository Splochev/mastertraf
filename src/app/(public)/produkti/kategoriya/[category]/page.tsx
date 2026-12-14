import type { Metadata } from "next";
import { metaDescription, pageTitle } from "@/utils/seoText";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCategories, getProducts, getProductsByCategory } from "@/data/products";
import { getCategoryContent } from "@/data/categoryContent";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { WebPageSchema } from "@/components/seo/StructuredData";
import { ProductCard } from "@/components/ui/ProductCard";

// Only categories that exist in the database; anything else is a 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map((c) => ({ category: c.slug }));
}

async function loadCategory(slug: string) {
  const categories = await getCategories();
  return categories.find((c) => c.slug === slug);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await loadCategory(slug);
  if (!category) return {};
  const content = getCategoryContent(category.slug, category.name);

  return {
    title: pageTitle(content.title),
    description: metaDescription(content.description),
    alternates: { canonical: `/produkti/kategoriya/${category.slug}` },
    openGraph: { title: content.title, description: content.description, type: "website" },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category: slug } = await params;
  const [category, categories] = await Promise.all([loadCategory(slug), getCategories()]);
  if (!category) notFound();

  const content = getCategoryContent(category.slug, category.name);
  const [products, allProducts] = await Promise.all([
    getProductsByCategory(category.slug),
    getProducts(),
  ]);
  // An empty category would be a page without content
  if (products.length === 0) notFound();
  const usedCategories = new Set(allProducts.map((p) => p.categorySlug));
  const visibleCategories = categories.filter((c) => usedCategories.has(c.slug));

  return (
    <>
      <WebPageSchema
        title={content.title}
        description={content.description}
        url={`/produkti/kategoriya/${category.slug}`}
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Продукти", href: "/produkti" }, { label: category.name }]} />

        <div className="mt-6">
          <h1 className="text-3xl font-bold text-neutral-900 sm:text-4xl">{content.heading}</h1>
          {content.intro.map((paragraph) => (
            <p key={paragraph.slice(0, 32)} className="mt-3 max-w-3xl text-lg leading-relaxed text-neutral-600">
              {paragraph}
            </p>
          ))}
        </div>

        {/* Other categories */}
        <nav className="mt-8" aria-label="Продуктови категории">
          <ul className="flex flex-wrap gap-2">
            <li>
              <Link
                href="/produkti"
                className="inline-block rounded-full border border-neutral-300 bg-white px-4 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:border-primary-300 hover:text-primary-600"
              >
                Всички
              </Link>
            </li>
            {visibleCategories.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/produkti/kategoriya/${c.slug}`}
                  aria-current={c.slug === category.slug ? "page" : undefined}
                  className={`inline-block rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    c.slug === category.slug
                      ? "bg-primary-500 text-white"
                      : "border border-neutral-300 bg-white text-neutral-700 hover:border-primary-300 hover:text-primary-600"
                  }`}
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </>
  );
}
