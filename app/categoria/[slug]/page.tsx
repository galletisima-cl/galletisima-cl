import { redirect } from "next/navigation";
import { MERGED_CATEGORIES } from "../../../lib/merged-categories";
import { productDisplayPrice } from "../../../lib/product-price";
import { categoryStructuredData, jsonLd, loadCategoryForPage, readSlug } from "../../../lib/seo";
import CategoryView from "./CategoryView";

type Params = Promise<{ slug: string }>;

// La categoría y sus productos se arman en el servidor para que Google reciba la
// lista en el HTML. Si la lectura falla, CategoryView la carga en el navegador.
export default async function CategoryPage({ params }: { params: Params }) {
  const slug = readSlug((await params).slug);
  const mergedInto = MERGED_CATEGORIES[slug];
  if (mergedInto) redirect(`/categoria/${mergedInto}`);
  const initial = await loadCategoryForPage(slug, productDisplayPrice);
  return <>
    {initial && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(categoryStructuredData(initial.category, initial.products)) }} />}
    <CategoryView key={slug} initial={initial} />
  </>;
}
