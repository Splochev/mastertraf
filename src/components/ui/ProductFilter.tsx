import Link from "next/link";
import { ProductCard } from "./ProductCard";
import type { Product } from "@/data/products";

interface Category {
  slug: string;
  name: string;
}

/**
 * All products grouped by category. Category chips and headings link to the
 * category landing pages (/produkti/kategoriya/[slug]) so search engines can find them.
 */
export function ProductFilter({
  products,
  categories,
}: Readonly<{
  products: Product[];
  categories: Category[];
}>) {
  const usedCategories = new Set(products.map((p) => p.categorySlug));
  const visibleCategories = categories.filter((c) => usedCategories.has(c.slug));

  return (
    <>
      <nav className="mt-8" aria-label="Продуктови категории">
        <ul className="flex flex-wrap gap-2">
          <li>
            <span
              aria-current="page"
              className="inline-block rounded-full bg-primary-500 px-4 py-1.5 text-sm font-medium text-white"
            >
              Всички
            </span>
          </li>
          {visibleCategories.map((cat) => (
            <li key={cat.slug}>
              <Link
                href={`/produkti/kategoriya/${cat.slug}`}
                className="inline-block rounded-full border border-neutral-300 bg-white px-4 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:border-primary-300 hover:text-primary-600"
              >
                {cat.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {visibleCategories.map((category) => {
        const categoryProducts = products.filter((p) => p.categorySlug === category.slug);

        return (
          <section key={category.slug} className="mt-12" aria-labelledby={`cat-${category.slug}`}>
            <h2 id={`cat-${category.slug}`} className="text-2xl font-bold text-neutral-900">
              <Link href={`/produkti/kategoriya/${category.slug}`} className="hover:text-primary-600">
                {category.name}
              </Link>
            </h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {categoryProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
