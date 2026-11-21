import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCatalog, getProduct, getProducts } from "@/lib/catalog/repository";
import type { Brand, Product } from "@/lib/catalog/schema";
import { pairedBelts, similarProducts } from "@/lib/catalog/related";
import { ProductView } from "@/components/product/product-view";
import { ProductCard } from "@/components/catalog/product-card";
import { RecentRow, SeenTracker } from "@/components/site/saved-views";
import { formatKM } from "@/lib/format";
import { siteUrl } from "@/lib/shop/config";

const CATEGORY_NAME = { farmerke: "Farmerke", pantalone: "Pantalone", kaisevi: "Kaiševi" } as const;

export async function generateStaticParams() {
  const products = await getProducts();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/proizvod/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return {};
  const title = `${p.name}, ${p.tagline}`;
  const description = `${p.description} ${formatKM(p.price)}.`;
  const img = p.images[0];
  return {
    title,
    description,
    alternates: { canonical: `/proizvod/${p.slug}` },
    openGraph: {
      type: "website",
      title,
      description,
      url: `/proizvod/${p.slug}`,
      images: img ? [{ url: img.src, width: img.width, height: img.height, alt: img.alt }] : undefined,
    },
  };
}

// The existence check below reads params before any Suspense boundary (so a missing product is a real 404);
// that blocks on the URL, so this segment opts out of static-shell / instant-navigation validation.
export const instant = false;

export default async function ProductPage({ params }: PageProps<"/proizvod/[slug]">) {
  // Existence is checked before any Suspense boundary, so a missing, draft or archived
  // product answers with a real 404 status (after streaming starts it could only be 200).
  const { slug } = await params;
  if (!(await getProduct(slug))) notFound();
  return (
    <Suspense fallback={<div className="min-h-[80vh]" aria-busy="true" />}>
      <ProductContent slug={slug} />
    </Suspense>
  );
}

async function ProductContent({ slug }: { slug: string }) {
  const { products, brands } = await getCatalog();
  const product = products.find((p) => p.slug === slug);
  if (!product) notFound();
  const brand = brands.find((b) => b.id === product.brandId)!;
  const brandOf = (id: string) => brands.find((b) => b.id === id);
  const compareWith = products.filter(
    (p) => p.id !== product.id && p.sizeSystem === "WL" && p.measurements.length > 0 && product.sizeSystem === "WL",
  );
  const similar = similarProducts(product, products);
  const belts = pairedBelts(product, products);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(product, brand) }} />
      <SeenTracker productId={product.id} />
      <ProductView product={product} brand={brand} brands={brands} compareWith={compareWith} />

      <div className="mx-auto max-w-[1600px] px-4 md:px-8">
        {similar.length > 0 && (
          <section aria-labelledby="slicni" className="mt-24 md:mt-28">
            <h2 id="slicni" className="seam display t-section border-b border-ink pb-5">
              Slični modeli
            </h2>
            <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-12 md:grid-cols-4 md:gap-x-5">
              {similar.map((p) => (
                <ProductCard key={p.id} product={p} brand={brandOf(p.brandId)} href={`/proizvod/${p.slug}`} />
              ))}
            </div>
          </section>
        )}

        {belts.length > 0 && (
          <section aria-labelledby="uz-model" className="mt-24 md:mt-28">
            <div className="seam flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-5">
              <h2 id="uz-model" className="display t-section">
                Uz {product.category === "pantalone" ? "pantalone" : "farmerke"}
              </h2>
              <p className="text-[0.8125rem] text-ink-3">Kaiš se bira po obimu struka, u cm.</p>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-12 md:grid-cols-4 md:gap-x-5">
              {belts.map((p) => (
                <ProductCard key={p.id} product={p} brand={brandOf(p.brandId)} href={`/proizvod/${p.slug}`} />
              ))}
            </div>
          </section>
        )}

        <RecentRow products={products} brands={brands} exclude={product.id} />
      </div>
    </>
  );
}

/** Product + breadcrumb structured data, so search results can show price and availability. */
function jsonLd(p: Product, brand: Brand) {
  const url = `${siteUrl}/proizvod/${p.slug}`;
  const inStock = p.variants.some((v) => v.stock > 0);
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: `${brand.name} ${p.name}`,
      description: p.description,
      image: p.images.map((i) => `${siteUrl}${i.src}`),
      brand: { "@type": "Brand", name: brand.name },
      sku: p.id,
      color: p.colors.map((c) => c.name).join(", "),
      material: p.fabric.composition.map((c) => `${c.pct} % ${c.fiber}`).join(", "),
      offers: {
        "@type": "Offer",
        url,
        priceCurrency: "BAM",
        price: p.price.toFixed(2),
        availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Početna", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: CATEGORY_NAME[p.category], item: `${siteUrl}/katalog?kategorija=${p.category}` },
        { "@type": "ListItem", position: 3, name: `${brand.name} ${p.name}`, item: url },
      ],
    },
  ];
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
