"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import ProductBenefitsFaq from "../../../components/ProductBenefitsFaq";
import PublicHeader from "../../../components/PublicHeader";
import { addCartItem } from "../../../lib/cart";
import { MANGUITO_PRICE, allowsManguito } from "../../../lib/manguito";
import { trackMetaEvent } from "../../../lib/meta-pixel";
import { trackProductView } from "../../../lib/popularity";
import { createClient } from "../../../lib/supabase/client";
import type { SeoProduct } from "../../../lib/seo";

type Product = SeoProduct;

export type ProductInitialData = { product: Product; sizePrices: Record<string, number> } | null;

const currency = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

function parseSizes(value: string) {
  return value.split(/[,;\n]+/).map((size) => size.trim()).filter(Boolean);
}

function firstImageOf(product: Product) {
  return [...(product.product_images || [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url || product.image_url || "";
}

export default function ProductView({ initial = null }: { initial?: ProductInitialData }) {
  const { slug } = useParams<{ slug: string }>();
  const [product, setProduct] = useState<Product | null>(initial?.product ?? null);
  const [selectedSize, setSelectedSize] = useState(initial ? parseSizes(initial.product.size)[0] || "" : "");
  const [quantity, setQuantity] = useState(1);
  const [manguito, setManguito] = useState(false);
  const [loading, setLoading] = useState(!initial);
  const [notFound, setNotFound] = useState(false);
  const [notice, setNotice] = useState("");
  const [sizePrices, setSizePrices] = useState<Record<string, number>>(initial?.sizePrices ?? {});
  const [selectedImageUrl, setSelectedImageUrl] = useState(initial ? firstImageOf(initial.product) : "");

  useEffect(() => {
    // Si el servidor ya entregó la ficha, solo se registra la visita.
    if (initial) {
      trackProductView(initial.product.id);
      return;
    }
    const supabase = createClient();
    const loadProduct = async () => {
      let result = await supabase.from("products").select("id,name,slug,sku,description,price,stock,size,image_url,product_images(image_url,sort_order)").eq("slug", slug).eq("active", true).maybeSingle();
      if (result.error) {
        const fallback = await supabase.from("products").select("id,name,slug,sku,description,price,stock,size,image_url").eq("slug", slug).eq("active", true).maybeSingle();
        result = { data: fallback.data ? { ...fallback.data, product_images: [] } : null, error: fallback.error } as typeof result;
      }
      const { data, error } = result;
        if (error || !data) setNotFound(true);
        else {
          setProduct(data);
          trackProductView(data.id);
          setSelectedImageUrl(firstImageOf(data));
          setSelectedSize(parseSizes(data.size)[0] || "");
          supabase.from("site_settings").select("value").eq("key", "product_size_prices").maybeSingle().then(({ data: setting }) => {
            try { setSizePrices(JSON.parse(setting?.value || "{}")[data.id] || {}); } catch { setSizePrices({}); }
          });
        }
        setLoading(false);
    };
    void loadProduct();
  }, [slug, initial]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const addToCart = () => {
    if (!product) return;
    if (parseSizes(product.size).length && !selectedSize) {
      setNotice("Selecciona una medida antes de agregar al carrito.");
      return;
    }
    const item = {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      size: selectedSize,
      price: sizePrices[selectedSize] ?? product.price,
      imageUrl: product.image_url,
      quantity,
      manguito: manguito && allowsManguito(product.name),
    };
    const unitPrice = item.price + (item.manguito ? MANGUITO_PRICE : 0);
    addCartItem(item);
    trackMetaEvent("AddToCart", {
      content_ids: [item.productId],
      contents: [{ id: item.productId, quantity: item.quantity, item_price: unitPrice }],
      content_type: "product",
      currency: "CLP",
      num_items: item.quantity,
      value: unitPrice * item.quantity,
    });
    setNotice(`${quantity} × ${product.name}${selectedSize ? ` · ${selectedSize}` : ""}${item.manguito ? " con manguito" : ""} agregado al carrito`);
  };

  if (loading) {
    return <main className="product-page"><PublicHeader /><section className="product-state"><span className="catalog-loader"><i /> Cargando producto…</span></section></main>;
  }

  if (notFound || !product) {
    return <main className="product-page"><PublicHeader /><section className="product-state"><Image src="/galletisima-logo.png" alt="Galletísima" width={240} height={94} /><h1>Producto no disponible</h1><p>Este producto no existe o ya no está publicado.</p><Link className="button primary" href="/?ver=todos#catalogo">Volver al catálogo</Link></section></main>;
  }

  const sizes = parseSizes(product.size);
  const basePrice = sizePrices[selectedSize] ?? product.price;
  const selectedPrice = basePrice ? basePrice + (manguito && allowsManguito(product?.name) ? MANGUITO_PRICE : 0) : basePrice;
  const gallery = (product.product_images || []).length
    ? [...product.product_images].sort((a, b) => a.sort_order - b.sort_order).map((image) => image.image_url)
    : product.image_url ? [product.image_url] : [];
  const moveGallery = (direction: -1 | 1) => {
    if (gallery.length < 2) return;
    const currentIndex = Math.max(0, gallery.indexOf(selectedImageUrl));
    setSelectedImageUrl(gallery[(currentIndex + direction + gallery.length) % gallery.length]);
  };

  return (
    <main className="product-page">
      <PublicHeader />
      <section className="product-detail shell">
        <div className="product-gallery">
          <div className={`product-detail-image ${selectedImageUrl ? "has-image" : ""}`} style={{ backgroundImage: selectedImageUrl ? `url(${selectedImageUrl})` : undefined }} role="img" aria-label={`${product.name}, cortador de galletas impreso en 3D`}>
            {gallery.length > 1 && <>
              <button type="button" className="product-gallery-arrow previous" onClick={() => moveGallery(-1)} aria-label="Ver foto anterior">‹</button>
              <button type="button" className="product-gallery-arrow next" onClick={() => moveGallery(1)} aria-label="Ver foto siguiente">›</button>
              <span className="product-gallery-count" aria-live="polite">{Math.max(0, gallery.indexOf(selectedImageUrl)) + 1} / {gallery.length}</span>
            </>}
          </div>
          {gallery.length > 1 && <div className="product-gallery-thumbnails" aria-label="Galería del producto">{gallery.map((url, index) => <button type="button" key={url} className={selectedImageUrl === url ? "selected" : ""} onClick={() => setSelectedImageUrl(url)} aria-label={`Ver foto ${index + 1}`}><img src={url} alt="" /></button>)}</div>}
        </div>
        <div className="product-detail-content">
          <p className="product-sku">SKU {product.sku}</p>
          <h1>{product.name}</h1>
          <strong className="product-detail-price" aria-live="polite">{selectedPrice ? currency.format(selectedPrice) : "Consultar"}</strong>
          <p className="product-description">{product.description || "Molde Galletísima creado para dar vida a tus ideas."}</p>
          <div className="product-order-panel">
            {sizes.length ? <fieldset className="size-selector"><legend>Selecciona una medida</legend><div>{sizes.map((size) => <button type="button" key={size} className={selectedSize === size ? "selected" : ""} aria-pressed={selectedSize === size} onClick={() => setSelectedSize(size)}><span>{size}</span>{sizePrices[size] ? <small>{currency.format(sizePrices[size])}</small> : null}</button>)}</div></fieldset> : <p className="size-pending">Medida por confirmar</p>}
            {allowsManguito(product.name) && <label className="manguito-option"><input type="checkbox" checked={manguito} onChange={(event) => setManguito(event.target.checked)} /><span>Agregar manguito para el stamp<small>Agarre para sostener el sello con facilidad · +{currency.format(MANGUITO_PRICE)} por unidad</small></span></label>}
            <div className="purchase-row">
              <div className="quantity-picker" aria-label="Cantidad"><button type="button" aria-label="Disminuir cantidad" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button><strong>{quantity}</strong><button type="button" aria-label="Aumentar cantidad" onClick={() => setQuantity((value) => value + 1)}>+</button></div>
              <button className="product-add" type="button" onClick={addToCart}>Agregar al carrito</button>
            </div>
            <div className="product-assurances">
              <span>♡ Diseñado con cariño</span>
              <span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 6.75h11.5v10H3zM14.5 10h3.25L21 13.25v3.5h-6.5z" />
                  <path d="M7.25 19a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Zm10.5 0a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z" />
                </svg>
                Envíos a todo Chile
              </span>
            </div>
          </div>
        </div>
      </section>
      <ProductBenefitsFaq />
      {notice && <div className="toast" role="status">{notice}</div>}
    </main>
  );
}
