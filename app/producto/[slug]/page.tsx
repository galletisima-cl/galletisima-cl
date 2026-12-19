import { jsonLd, loadProductForPage, productStructuredData, readSlug } from "../../../lib/seo";
import ProductView from "./ProductView";

type Params = Promise<{ slug: string }>;

// La ficha se arma en el servidor para que Google reciba nombre, precio, fotos y
// descripción en el HTML. Si la lectura falla, ProductView la carga en el navegador.
export default async function ProductPage({ params }: { params: Params }) {
  const slug = readSlug((await params).slug);
  const initial = await loadProductForPage(slug);
  return <>
    {initial && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(productStructuredData(initial.product, initial.sizePrices)) }} />}
    <ProductView key={slug} initial={initial} />
  </>;
}
