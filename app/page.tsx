"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CartDrawer from "../components/CartDrawer";
import MobileCategoryAccordions from "../components/MobileCategoryAccordions";
import InstagramFeed from "../components/InstagramFeed";
import ClientasFelices from "../components/ClientasFelices";
import HeroReels from "../components/HeroReels";
import { createClient } from "../lib/supabase/client";
import { CART_UPDATED_EVENT, readCartCount } from "../lib/cart";
import { DEFAULT_HERO_CONTENT, HERO_SETTING_KEYS } from "../lib/hero-content";
import { resolveNavHref } from "../lib/nav-link";
import { useGaSearch } from "../lib/use-ga-search";
import { createSearchMatcher, searchProducts } from "../lib/search-synonyms";
import { comparePopularity, loadPopularity, type PopularityMap } from "../lib/popularity";
import { productDisplayPrice } from "../lib/product-price";
import { createWhatsappUrl } from "../lib/whatsapp";
import { trackWhatsappClick } from "../lib/whatsapp-tracking";

type Category = { id: string; name: string; slug: string };
type CategoryFeatureBanner = { categoryId: string; imageUrl: string; mobileImageUrl?: string };
type NavigationLink = { id: string; label: string; href: string; tone?: string; hidden?: boolean };
type NavigationConfig = { menus: { id: string; label: string }[]; links?: NavigationLink[]; itemOrder?: string[]; categoryMenu: Record<string, string>; categoryOrder: string[] };
const defaultLinks: NavigationLink[] = [{ id: "home", label: "Inicio", href: "#inicio" }, { id: "altars", label: "Altares", href: "/categoria/todo-altares" }, { id: "tools", label: "Herramientas", href: "/?buscar=herramientas#catalogo" }, { id: "all", label: "Ver todo", href: "/?ver=todos#catalogo" }, { id: "advent", label: "Calendarios de Adviento", href: "/categoria/calendarios-de-adviento", tone: "navidad" }, { id: "christmas", label: "Navidad", href: "/categoria/todo-navidad", tone: "verde" }, { id: "snoopy", label: "Snoopy", href: "/categoria/todo-snoopy", tone: "snoopy" }, { id: "more", label: "Más", href: "/contacto" }];
const defaultNavigation: NavigationConfig = { menus: [{ id: "celebrations", label: "Celebraciones" }, { id: "characters", label: "Personajes" }, { id: "themes", label: "Temáticas" }], links: defaultLinks, itemOrder: ["link:home", "menu:celebrations", "menu:characters", "menu:themes", "link:altars", "link:tools", "link:all", "link:more"], categoryMenu: {}, categoryOrder: [] };

const fallbackCategories: Category[] = [
  { id: "navidad", name: "Todo Navidad", slug: "todo-navidad" },
  { id: "baby-shower", name: "Todo Baby Shower", slug: "todo-baby-shower" },
  { id: "halloween", name: "Todo Halloween", slug: "todo-halloween" },
  { id: "stitch", name: "Todo Stitch", slug: "todo-stitch" },
  { id: "pokemon", name: "Todo Pokemon", slug: "todo-pokemon" },
  { id: "futbol", name: "Todo Futbol", slug: "todo-futbol" },
];

const groupMatchers = {
  celebrations: ["navidad", "baby-shower", "halloween", "ninos", "papa", "mama", "celebracion", "fiestas-patrias", "bebes"],
  characters: ["toy", "snoopy", "stitch", "pokemon", "bluey", "gabby", "marvel", "pooh", "disney", "bob-esponja", "pawpatrol", "spiderman", "lilo", "netflix"],
};

function displayCategory(name: string) {
  return name.replace(/^todo\s+/i, "");
}

function categoryHref(slug: string) {
  return `/categoria/${encodeURIComponent(slug)}`;
}

function groupCategories(categories: Category[]) {
  const celebrations: Category[] = [];
  const characters: Category[] = [];
  const themes: Category[] = [];
  categories.forEach((category) => {
    if (groupMatchers.celebrations.some((term) => category.slug.includes(term))) celebrations.push(category);
    else if (groupMatchers.characters.some((term) => category.slug.includes(term))) characters.push(category);
    else themes.push(category);
  });
  return { celebrations, characters, themes };
}

const COLLECTIONS_PREVIEW = 14; // dos filas completas de 7 en escritorio

type PublicProduct = {
  id: string;
  slug: string;
  name: string;
  size: string;
  price: number;
  image_url: string;
  featured: boolean;
  created_at?: string | null;
  product_categories?: { category_id: string }[];
  pos?: string;
};

const currency = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});
const CAROUSEL_SPEED_PX_PER_SECOND = 32;
const CAROUSEL_MANUAL_PAUSE_MS = 5000;

function moveCarousel(carousel: HTMLDivElement | null, left: number) {
  if (!carousel) return;
  carousel.dispatchEvent(new Event("carousel-manual-navigation"));
  carousel.scrollBy({ left, behavior: "smooth" });
}

function useContinuousCarousel(carouselRef: { current: HTMLDivElement | null }, itemCount: number) {
  useEffect(() => {
    const carousel = carouselRef.current;
    if (!carousel || itemCount === 0) return;
    let frameId = 0;
    let previousTime = 0;
    let lastFrameTime = performance.now();
    let pendingDistance = 0;
    let interacting = false;
    let activePointerId: number | null = null;
    let dragStartX = 0;
    let dragStartScrollLeft = 0;
    let dragged = false;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchDirection: "pending" | "horizontal" | "vertical" = "pending";
    let suppressClickUntil = 0;
    let resumeAt = 0;
    let recoveryTimer = 0;
    const cycleMarkers = () => ({
      middle: carousel.querySelector<HTMLElement>('[data-carousel-copy="1"]')?.offsetLeft || 0,
      third: carousel.querySelector<HTMLElement>('[data-carousel-copy="2"]')?.offsetLeft || 0,
    });
    const startAtMiddle = window.requestAnimationFrame(() => {
      const { middle } = cycleMarkers();
      if (middle) carousel.scrollLeft = middle;
    });
    const animate = (time: number) => {
      lastFrameTime = performance.now();
      const elapsed = previousTime ? Math.min(time - previousTime, 50) : 0;
      previousTime = time;
      if (!interacting && performance.now() >= resumeAt && carousel.scrollWidth > carousel.clientWidth + 2) {
        pendingDistance += CAROUSEL_SPEED_PX_PER_SECOND * elapsed / 1000;
        const wholePixels = Math.trunc(pendingDistance);
        if (wholePixels !== 0) {
          carousel.scrollLeft += wholePixels;
          pendingDistance -= wholePixels;
        }
        const { middle, third } = cycleMarkers();
        const cycleWidth = third - middle;
        if (cycleWidth > 0 && carousel.scrollLeft >= third) carousel.scrollLeft -= cycleWidth;
        else if (cycleWidth > 0 && carousel.scrollLeft <= 1) carousel.scrollLeft += cycleWidth;
      }
      frameId = window.requestAnimationFrame(animate);
    };
    const restartAnimation = () => {
      window.cancelAnimationFrame(frameId);
      previousTime = performance.now();
      lastFrameTime = performance.now();
      frameId = window.requestAnimationFrame(animate);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !event.isPrimary || event.button !== 0) return;
      interacting = true;
      pendingDistance = 0;
      activePointerId = event.pointerId;
      dragStartX = event.clientX;
      dragStartScrollLeft = carousel.scrollLeft;
      dragged = false;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!interacting || event.pointerId !== activePointerId) return;
      const distanceX = event.clientX - dragStartX;
      if (Math.abs(distanceX) > 4) {
        if (!dragged) carousel.setPointerCapture(event.pointerId);
        dragged = true;
        event.preventDefault();
        carousel.scrollLeft = dragStartScrollLeft - distanceX;
      }
    };
    const onPointerUp = (event: PointerEvent) => {
      if (activePointerId !== null && event.pointerId !== activePointerId) return;
      if (activePointerId !== null && carousel.hasPointerCapture(activePointerId)) carousel.releasePointerCapture(activePointerId);
      if (dragged) {
        suppressClickUntil = performance.now() + 250;
        resumeAt = performance.now() + CAROUSEL_MANUAL_PAUSE_MS;
      }
      interacting = false;
      activePointerId = null;
      previousTime = performance.now();
    };
    const onClick = (event: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      touchStartX = event.touches[0].clientX;
      touchStartY = event.touches[0].clientY;
      touchDirection = "pending";
      interacting = true;
      pendingDistance = 0;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1 || touchDirection !== "pending") return;
      const distanceX = event.touches[0].clientX - touchStartX;
      const distanceY = event.touches[0].clientY - touchStartY;
      if (Math.max(Math.abs(distanceX), Math.abs(distanceY)) <= 8) return;
      touchDirection = Math.abs(distanceX) > Math.abs(distanceY) ? "horizontal" : "vertical";
      if (touchDirection === "vertical") interacting = false;
    };
    const onTouchEnd = () => {
      if (touchDirection === "horizontal") {
        resumeAt = performance.now() + CAROUSEL_MANUAL_PAUSE_MS;
        suppressClickUntil = performance.now() + 250;
      }
      interacting = false;
      touchDirection = "pending";
      previousTime = performance.now();
      restartAnimation();
    };
    const onManualNavigation = () => {
      interacting = false;
      resumeAt = performance.now() + CAROUSEL_MANUAL_PAUSE_MS;
      pendingDistance = 0;
      previousTime = performance.now();
    };
    const onPageShow = () => restartAnimation();
    const recoverAfterGlobalGesture = () => {
      restartAnimation();
      window.clearTimeout(recoveryTimer);
      recoveryTimer = window.setTimeout(restartAnimation, 180);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") restartAnimation();
    };
    const watchdog = window.setInterval(() => {
      if (document.visibilityState === "visible" && performance.now() - lastFrameTime > 750) restartAnimation();
    }, 1000);
    carousel.addEventListener("pointerdown", onPointerDown);
    carousel.addEventListener("pointermove", onPointerMove, { passive: false });
    carousel.addEventListener("click", onClick, true);
    carousel.addEventListener("touchstart", onTouchStart, { passive: true });
    carousel.addEventListener("touchmove", onTouchMove, { passive: true });
    carousel.addEventListener("pointerup", onPointerUp);
    carousel.addEventListener("pointercancel", onPointerUp);
    carousel.addEventListener("touchend", onTouchEnd, { passive: true });
    carousel.addEventListener("touchcancel", onTouchEnd, { passive: true });
    carousel.addEventListener("carousel-manual-navigation", onManualNavigation);
    window.addEventListener("touchend", recoverAfterGlobalGesture, { passive: true });
    window.addEventListener("touchcancel", recoverAfterGlobalGesture, { passive: true });
    window.addEventListener("scrollend", recoverAfterGlobalGesture, { passive: true });
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    restartAnimation();
    return () => {
      window.clearInterval(watchdog);
      window.clearTimeout(recoveryTimer);
      window.cancelAnimationFrame(startAtMiddle);
      window.cancelAnimationFrame(frameId);
      carousel.removeEventListener("pointerdown", onPointerDown);
      carousel.removeEventListener("pointermove", onPointerMove);
      carousel.removeEventListener("click", onClick, true);
      carousel.removeEventListener("touchstart", onTouchStart);
      carousel.removeEventListener("touchmove", onTouchMove);
      carousel.removeEventListener("pointerup", onPointerUp);
      carousel.removeEventListener("pointercancel", onPointerUp);
      carousel.removeEventListener("touchend", onTouchEnd);
      carousel.removeEventListener("touchcancel", onTouchEnd);
      carousel.removeEventListener("carousel-manual-navigation", onManualNavigation);
      window.removeEventListener("touchend", recoverAfterGlobalGesture);
      window.removeEventListener("touchcancel", recoverAfterGlobalGesture);
      window.removeEventListener("scrollend", recoverAfterGlobalGesture);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [carouselRef, itemCount]);
}

function DesktopCategoryMenu({ label, menuKey, categories, openMenu, setOpenMenu, alignRight = false }: { label: string; menuKey: string; categories: Category[]; openMenu: string | null; setOpenMenu: (key: string | null) => void; alignRight?: boolean }) {
  const open = openMenu === menuKey;
  return <div className={`mega-menu ${alignRight ? "align-right" : ""}`}><button className="nav-pill" aria-expanded={open} aria-controls={`mega-${menuKey}`} onClick={() => setOpenMenu(open ? null : menuKey)}>{label}<span aria-hidden="true">⌄</span></button>{open && <div className="mega-panel" id={`mega-${menuKey}`}><div className="mega-title"><small>Explorar</small><strong>{label}</strong></div><div className="mega-links">{categories.map((category) => <a key={category.id} href={categoryHref(category.slug)} onClick={() => setOpenMenu(null)}>{displayCategory(category.name)}<span>→</span></a>)}</div></div>}</div>;
}

function CollectionCarousel({ id, title, eyebrow, categories, categoryImage, mobileImages }: {
  id: string; title: string; eyebrow: string; categories: Category[];
  categoryImage: (category: Category) => string; mobileImages: Record<string, string>;
}) {
  const carouselRef = useRef<HTMLDivElement>(null);
  useContinuousCarousel(carouselRef, categories.length);
  if (!categories.length) return null;

  return <section className={`category-carousel-section ${id}-section`} aria-labelledby={`${id}-title`}>
    <div className="shell category-carousel-heading"><div><p className="eyebrow">{eyebrow}</p><h2 id={`${id}-title`}>{title}</h2></div></div>
    <div className="category-carousel-frame shell">
      <div className="category-carousel-controls side-controls">
        <button type="button" aria-label={`Ver anteriores de ${title}`} onClick={() => moveCarousel(carouselRef.current, -420)}>←</button>
        <button type="button" aria-label={`Ver más de ${title}`} onClick={() => moveCarousel(carouselRef.current, 420)}>→</button>
      </div>
      <div className="category-carousel continuous-carousel" ref={carouselRef} aria-label={`Colecciones de ${title}`}>
        {[0, 1, 2].flatMap(copy => categories.map((category, index) => {
          const image = categoryImage(category);
          return <Link className="category-carousel-card" data-carousel-copy={index === 0 ? copy : undefined} aria-hidden={copy !== 1} tabIndex={copy === 1 ? undefined : -1} key={`${copy}-${category.id}`} href={categoryHref(category.slug)}>
            <picture>{mobileImages[category.id] && <source media="(max-width: 650px)" srcSet={mobileImages[category.id]} />}{image ? <Image src={image} alt={displayCategory(category.name)} width={260} height={220} unoptimized /> : <span className="category-image-placeholder">♡</span>}</picture>
            <strong>{displayCategory(category.name)}</strong><small>Ver colección →</small>
          </Link>;
        }))}
      </div>
    </div>
  </section>;
}

function FeaturedCategoryBanner({ banner, category, products }: { banner: CategoryFeatureBanner; category: Category; products: PublicProduct[] }) {
  const carouselRef = useRef<HTMLDivElement>(null);
  useContinuousCarousel(carouselRef, products.length);
  const move = useCallback((direction: -1 | 1) => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    const card = carousel.querySelector<HTMLElement>(".featured-product-card");
    const gap = Number.parseFloat(window.getComputedStyle(carousel).gap) || 0;
    moveCarousel(carousel, direction * ((card?.offsetWidth || 190) + gap));
  }, []);

  return (
    <article
      className="category-feature-banner"
      style={{ "--feature-desktop": `url(${banner.imageUrl})`, "--feature-mobile": banner.mobileImageUrl ? `url(${banner.mobileImageUrl})` : undefined } as React.CSSProperties}
    >
      <span className="category-feature-copy">
        <small>Categoría destacada</small>
        <strong>{displayCategory(category.name)}</strong>
        <Link href={categoryHref(category.slug)}>Ver colección →</Link>
      </span>
      {products.length > 0 && <div className="featured-products-wrap">
        <div className="featured-products-controls">
          <button type="button" aria-label={`Ver productos anteriores de ${displayCategory(category.name)}`} onClick={() => move(-1)}>←</button>
          <button type="button" aria-label={`Ver más productos de ${displayCategory(category.name)}`} onClick={() => move(1)}>→</button>
        </div>
        <div
          className="featured-products-carousel continuous-carousel"
          ref={carouselRef}
          aria-label={`Productos de ${displayCategory(category.name)}`}
        >
          {[0, 1, 2].flatMap((copy) => products.map((product, index) => <Link className="featured-product-card" data-carousel-copy={index === 0 ? copy : undefined} aria-hidden={copy !== 1} tabIndex={copy === 1 ? undefined : -1} key={`${copy}-${product.id}`} href={`/producto/${product.slug}`}>
            <span><img src={product.image_url} alt={product.name} loading="lazy" /></span>
            <strong>{product.name}</strong>
            <small>desde {currency.format(product.price)}</small>
          </Link>))}
        </div>
      </div>}
    </article>
  );
}

// Secciones navideñas de la portada: "Tus cortadores favoritos" (cuando la temporada
// elegida es Navidad) y "Especial de Navidad". Cambiar a true para volver a mostrarlas.
const MOSTRAR_SECCIONES_NAVIDAD: boolean = false;

export default function Home() {
  const [cart, setCart] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState("56936658541");
  const [heroBannerUrl, setHeroBannerUrl] = useState("");
  const [heroMobileBannerUrl, setHeroMobileBannerUrl] = useState("");
  const [heroContent, setHeroContent] = useState(DEFAULT_HERO_CONTENT);
  const [categoryBannerUrls, setCategoryBannerUrls] = useState<Record<string, string>>({});
  const [categoryMobileBannerUrls, setCategoryMobileBannerUrls] = useState<Record<string, string>>({});
  const [categoryFeatureBanners, setCategoryFeatureBanners] = useState<CategoryFeatureBanner[]>([]);
  const [navigationConfig, setNavigationConfig] = useState<NavigationConfig>(defaultNavigation);
  const [allProducts, setAllProducts] = useState<PublicProduct[]>([]);
  const [catalogPage, setCatalogPage] = useState(1);
  const [seasonalCategoryId, setSeasonalCategoryId] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [productSearch, setProductSearch] = useState("");
  useGaSearch(productSearch, "catalogo");
  const [menuSearch, setMenuSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [productSort, setProductSort] = useState("popular");
  const [popularity, setPopularity] = useState<PopularityMap>({});
  const [showAllCollections, setShowAllCollections] = useState(false);
  const [catalogCategories, setCatalogCategories] = useState<Category[]>(fallbackCategories);
  const [openDesktopMenu, setOpenDesktopMenu] = useState<string | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const seasonalCarouselRef = useRef<HTMLDivElement>(null);
  const gingerCarouselRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filteredProducts = useMemo(() => {
    const selectedCategory = catalogCategories.find((category) => category.slug === categoryFilter);
    const inSelectedCategory = allProducts.filter((product) => !selectedCategory || product.product_categories?.some((link) => link.category_id === selectedCategory.id));
    const { byName, byCategory } = searchProducts(inSelectedCategory, catalogCategories, productSearch);
    const sortProducts = (a: PublicProduct, b: PublicProduct) => {
      if (productSort === "price-asc") return a.price - b.price;
      if (productSort === "price-desc") return b.price - a.price;
      if (productSort === "name-desc") return b.name.localeCompare(a.name, "es");
      if (productSort === "name-asc") return a.name.localeCompare(b.name, "es");
      return comparePopularity(a, b, popularity);
    };
    // Primero los que tienen la palabra en el nombre; luego el resto de su categoría.
    return [...byName.sort(sortProducts), ...byCategory.sort(sortProducts)];
  }, [allProducts, catalogCategories, categoryFilter, productSearch, productSort, popularity]);
  const matchesMenuSearch = createSearchMatcher(menuSearch);
  const visibleMenuCategories = catalogCategories.filter((category) => matchesMenuSearch(category.name));

  useEffect(() => {
    const initialSync = window.setTimeout(() => setCart(readCartCount()), 0);
    const syncCart = (event: Event) => setCart((event as CustomEvent<number>).detail ?? readCartCount());
    window.addEventListener(CART_UPDATED_EVENT, syncCart);
    window.addEventListener("storage", syncCart);
    return () => {
      window.clearTimeout(initialSync);
      window.removeEventListener(CART_UPDATED_EVENT, syncCart);
      window.removeEventListener("storage", syncCart);
    };
  }, []);

  useEffect(() => {
    const updateBackToTop = () => setShowBackToTop(window.scrollY > 650);
    updateBackToTop();
    window.addEventListener("scroll", updateBackToTop, { passive: true });
    return () => window.removeEventListener("scroll", updateBackToTop);
  }, []);

  const showCatalog = () => {
    setCategoryFilter("");
    setCatalogPage(1);
    const catalog = document.getElementById("catalogo");
    if (!catalog) return;
    // Remove the existing hash first so clicking the same call-to-action always
    // starts a fresh navigation, even after the user has manually scrolled up.
    window.history.replaceState(null, "", window.location.pathname);
    window.requestAnimationFrame(() => {
      const top = catalog.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top, behavior: "smooth" });
      window.history.replaceState(null, "", `${window.location.pathname}?ver=todos#catalogo`);
    });
  };

  const returnToTop = () => {
    window.history.replaceState(null, "", window.location.pathname);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    void loadPopularity().then(setPopularity);
  }, []);

  useEffect(() => {
    // Enlaces antiguos (/?categoria=slug) llevan ahora a la página de la categoría.
    const legacyParams = new URLSearchParams(window.location.search);
    const legacyCategory = legacyParams.get("ver") === "todos" ? null : legacyParams.get("categoria");
    if (legacyCategory) { window.location.replace(`/categoria/${encodeURIComponent(legacyCategory)}`); return; }
    const supabase = createClient();
    Promise.all([
      supabase.from("site_settings").select("key,value").in("key", ["whatsapp_number", "hero_banner_url", "hero_mobile_banner_url", ...Object.values(HERO_SETTING_KEYS), "category_banner_urls", "category_mobile_banner_urls", "category_feature_banners", "category_navigation", "product_size_prices", "seasonal_category_id", "instagram_url"]),
      supabase.from("categories").select("id,name,slug").eq("active", true).order("name"),
      supabase
        .from("products")
        .select("id,slug,name,size,price,image_url,featured,created_at,product_categories(category_id)")
        .eq("active", true)
        .order("name"),
    ]).then(([settingsResult, categoriesResult, allProductsResult]) => {
      const settings = Object.fromEntries((settingsResult.data || []).map((setting) => [setting.key, setting.value]));
      if (settings.whatsapp_number) setWhatsappNumber(settings.whatsapp_number);
      if (settings.hero_banner_url) setHeroBannerUrl(settings.hero_banner_url);
      if (settings.hero_mobile_banner_url) setHeroMobileBannerUrl(settings.hero_mobile_banner_url);
      setHeroContent({
        eyebrow: settings[HERO_SETTING_KEYS.eyebrow] || DEFAULT_HERO_CONTENT.eyebrow,
        title: settings[HERO_SETTING_KEYS.title] || DEFAULT_HERO_CONTENT.title,
        subtitle: settings[HERO_SETTING_KEYS.subtitle] || DEFAULT_HERO_CONTENT.subtitle,
        primaryButton: settings[HERO_SETTING_KEYS.primaryButton] || DEFAULT_HERO_CONTENT.primaryButton,
        secondaryButton: settings[HERO_SETTING_KEYS.secondaryButton] || DEFAULT_HERO_CONTENT.secondaryButton,
      });
      if (settings.seasonal_category_id) setSeasonalCategoryId(settings.seasonal_category_id);
      if (settings.instagram_url) setInstagramUrl(settings.instagram_url);
      if (settings.category_banner_urls) {
        try {
          setCategoryBannerUrls(JSON.parse(settings.category_banner_urls));
        } catch {
          setCategoryBannerUrls({});
        }
      }
      if (settings.category_mobile_banner_urls) {
        try { setCategoryMobileBannerUrls(JSON.parse(settings.category_mobile_banner_urls)); } catch { setCategoryMobileBannerUrls({}); }
      }
      if (settings.category_feature_banners) {
        try {
          setCategoryFeatureBanners(JSON.parse(settings.category_feature_banners));
        } catch {
          setCategoryFeatureBanners([]);
        }
      }
      if (settings.category_navigation) {
        try { setNavigationConfig(JSON.parse(settings.category_navigation)); } catch { setNavigationConfig(defaultNavigation); }
      }
      if (categoriesResult.data?.length) setCatalogCategories(categoriesResult.data);
      if (allProductsResult.data) {
        const searchParams = new URLSearchParams(window.location.search);
        const initialSearch = searchParams.get("buscar") || "";
        setCategoryFilter("");
        setProductSearch(initialSearch);
        let configuredPrices: Record<string, Record<string, number>> = {};
        try { configuredPrices = JSON.parse(settings.product_size_prices || "{}"); } catch { configuredPrices = {}; }
        setAllProducts(allProductsResult.data.map((product) => ({
          ...product,
          price: productDisplayPrice(product, configuredPrices),
        })));
        setCatalogPage(1);
      }
    });
  }, []);

  useEffect(() => {
    const refreshHeroAfterReturn = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      const supabase = createClient();
      void supabase
        .from("site_settings")
        .select("key,value")
        .in("key", ["hero_banner_url", "hero_mobile_banner_url"])
        .then(({ data }) => {
          const settings = Object.fromEntries((data || []).map((setting) => [setting.key, setting.value]));
          setHeroBannerUrl(settings.hero_banner_url || "");
          setHeroMobileBannerUrl(settings.hero_mobile_banner_url || "");
        });
    };
    window.addEventListener("pageshow", refreshHeroAfterReturn);
    return () => window.removeEventListener("pageshow", refreshHeroAfterReturn);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  useEffect(() => {
    const closeDesktopMenu = (event: MouseEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenDesktopMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenDesktopMenu(null);
    };
    document.addEventListener("pointerdown", closeDesktopMenu);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeDesktopMenu);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const publicCategories = catalogCategories;
  const categoryGroups = groupCategories(publicCategories);
  const orderedCategories = [...publicCategories].sort((a, b) => {
    const ai = navigationConfig.categoryOrder.indexOf(a.id);
    const bi = navigationConfig.categoryOrder.indexOf(b.id);
    return (ai < 0 ? 9999 : ai) - (bi < 0 ? 9999 : bi) || a.name.localeCompare(b.name, "es");
  });
  const navLink = (id: string) => navigationConfig.links?.find((item) => item.id === id) || defaultLinks.find((item) => item.id === id)!;
  const publicNavOrder = navigationConfig.itemOrder || defaultNavigation.itemOrder!;
  const closeMobileMenu = () => setMenuOpen(false);
  const closeCart = useCallback(() => setCartOpen(false), []);
  const seasonalCategory = publicCategories.find((category) => category.id === seasonalCategoryId) || publicCategories.find((category) => /fiestas patrias/i.test(category.name));
  const gingerProducts = allProducts.filter((product) => /jengibre/i.test(product.name) && product.image_url);
  useContinuousCarousel(gingerCarouselRef, gingerProducts.length);
  const seasonalProducts = seasonalCategory ? allProducts.filter((product) => product.product_categories?.some((link) => link.category_id === seasonalCategory.id) && product.image_url) : [];
  const collectionSections = [
    { id: "celebrations", title: "Celebraciones", eyebrow: "CELEBRA A TU MANERA", labelMatcher: /celebr/i },
    { id: "characters", title: "Personajes", eyebrow: "TUS PERSONAJES FAVORITOS", labelMatcher: /personaj/i },
    { id: "themes", title: "Temáticas", eyebrow: "UNA IDEA PARA CADA OCASIÓN", labelMatcher: /tem[aá]tic/i },
  ].map(section => {
    const menu = navigationConfig.menus.find(menu => menu.id === section.id) || navigationConfig.menus.find(menu => section.labelMatcher.test(menu.label));
    const fallback = categoryGroups[section.id as keyof typeof categoryGroups];
    const categories = orderedCategories.filter(category => {
      if (Object.prototype.hasOwnProperty.call(navigationConfig.categoryMenu, category.id)) return navigationConfig.categoryMenu[category.id] === (menu?.id || section.id);
      return fallback.some(candidate => candidate.id === category.id);
    });
    return { ...section, categories };
  });
  useContinuousCarousel(seasonalCarouselRef, seasonalProducts.length);
  // "Todas las colecciones": primero la categoría de temporada y luego las que más
  // venden (después vistas y búsquedas). Se ocultan las que no tienen productos.
  const categoryScores = new Map<string, { sales: number; views: number; searches: number; products: number }>();
  for (const product of allProducts) {
    const score = popularity[product.id];
    for (const link of product.product_categories || []) {
      const current = categoryScores.get(link.category_id) || { sales: 0, views: 0, searches: 0, products: 0 };
      current.products += 1;
      current.sales += score?.sales ?? 0;
      current.views += score?.views ?? 0;
      current.searches += score?.searches ?? 0;
      categoryScores.set(link.category_id, current);
    }
  }
  const collectionCategories = orderedCategories
    .map((category, index) => ({ category, index, score: categoryScores.get(category.id) }))
    .filter(({ score }) => allProducts.length === 0 || (score?.products ?? 0) > 0)
    .sort((a, b) =>
      Number(b.category.id === seasonalCategory?.id) - Number(a.category.id === seasonalCategory?.id) ||
      (b.score?.sales ?? 0) - (a.score?.sales ?? 0) ||
      (b.score?.views ?? 0) - (a.score?.views ?? 0) ||
      (b.score?.searches ?? 0) - (a.score?.searches ?? 0) ||
      a.index - b.index)
    .map(({ category }) => category);
  const visibleCollectionCategories = showAllCollections ? collectionCategories : collectionCategories.slice(0, COLLECTIONS_PREVIEW);
  const categoryImage = (category: Category) => categoryBannerUrls[category.id] || allProducts.find((product) => product.image_url && product.product_categories?.some((link) => link.category_id === category.id))?.image_url || "";
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / 50));
  const pageProducts = filteredProducts.slice((catalogPage - 1) * 50, catalogPage * 50);
  const goToCatalogPage = (page: number) => { setCatalogPage(Math.max(1, Math.min(page, pageCount))); document.getElementById("catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  return (
    <main>
      <div className="benefit-bar">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.75h11.5v10H3zM14.5 10h3.25L21 13.25v3.5h-6.5z"/><path d="M7.25 19a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Zm10.5 0a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z"/></svg><b>Envíos a todo Chile</b></span>
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 10.5-10.5M12.75 5.75l5.5 5.5M15.5 3l.6 1.9L18 5.5l-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6.6-1.9ZM7 7l.45 1.55L9 9l-1.55.45L7 11l-.45-1.55L5 9l1.55-.45L7 7Z"/></svg><b>Personalizados sin costo extra</b></span>
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 20 6v5.4c0 4.6-3.1 7.7-8 9.6-4.9-1.9-8-5-8-9.6V6l8-3Z"/><path d="m8.5 12 2.25 2.25L15.75 9"/></svg><b>Compra 100% segura</b></span>
      </div>

      <header className="header shell">
        <nav className="desktop-nav" aria-label="Navegación principal" ref={navRef}>
          {publicNavOrder.map((entry, index) => {
            if (entry.startsWith("link:")) {
              const id = entry.slice(5), link = navLink(id);
              if (!link || link.hidden) return null;
              const assignedCategories = orderedCategories.filter((category) => navigationConfig.categoryMenu[category.id] === entry);
              if (id !== "home" && assignedCategories.length) return <DesktopCategoryMenu key={entry} label={link.label} menuKey={entry} categories={assignedCategories} openMenu={openDesktopMenu} setOpenMenu={setOpenDesktopMenu} alignRight={index >= publicNavOrder.length - 2} />;
              if (id === "more") return null;
              return <Link key={entry} className={`nav-pill ${id === "all" ? "nav-all" : ""} ${link.tone ? `nav-tone-${link.tone}` : ""}`} href={resolveNavHref(link, orderedCategories)} onClick={id === "all" ? () => { setCategoryFilter(""); setCatalogPage(1); } : undefined}>{link.label}</Link>;
            }
            const menu = navigationConfig.menus.find((item) => `menu:${item.id}` === entry);
            if (!menu) return null;
            const menuCategories = orderedCategories.filter((category) => {
              if (Object.prototype.hasOwnProperty.call(navigationConfig.categoryMenu, category.id)) return navigationConfig.categoryMenu[category.id] === menu.id;
              return (categoryGroups[menu.id as keyof typeof categoryGroups] || []).some((fallbackCategory) => fallbackCategory.id === category.id);
            });
            return <DesktopCategoryMenu key={menu.id} label={menu.label} menuKey={menu.id} categories={menuCategories} openMenu={openDesktopMenu} setOpenMenu={setOpenDesktopMenu} alignRight={index >= navigationConfig.menus.length - 1} />;
          })}
          <Link className="nav-pill nav-custom" href="/como-pedir">Personalizados ✦</Link>
          {publicNavOrder.includes("link:more") && (
            <div className="mega-menu align-right" key="more"><button className="nav-pill" type="button" aria-expanded={openDesktopMenu === "more"} aria-controls="mega-more" onClick={() => setOpenDesktopMenu(openDesktopMenu === "more" ? null : "more")}>{navLink("more").label} <span aria-hidden="true">⌄</span></button>{openDesktopMenu === "more" && <div className="mega-panel more-panel" id="mega-more"><div className="mega-links"><Link href="/como-pedir" onClick={() => setOpenDesktopMenu(null)}>Cómo pedir personalizado <span>→</span></Link><Link href="/seguimiento" onClick={() => setOpenDesktopMenu(null)}>Seguimiento de pedido <span>→</span></Link><Link href="/contacto" onClick={() => setOpenDesktopMenu(null)}>Contacto <span>→</span></Link><Link href="/terminos-y-condiciones" onClick={() => setOpenDesktopMenu(null)}>Términos y Condiciones <span>→</span></Link><Link href="/politica-de-reembolso" onClick={() => setOpenDesktopMenu(null)}>Política de reembolso <span>→</span></Link><Link href="/politica-de-privacidad" onClick={() => setOpenDesktopMenu(null)}>Política de privacidad <span>→</span></Link></div></div>}</div>
          )}
        </nav>
        <button className="category-trigger" aria-label="Abrir categorías" aria-expanded={menuOpen} aria-controls="mobile-category-drawer" onClick={() => setMenuOpen(true)}>
          <span aria-hidden="true">☰</span>
        </button>
        <a className="brand" href="#inicio" aria-label="Galletísima, inicio">
          <Image src="/galletisima-logo.png" alt="Galletísima" width={360} height={140} priority />
        </a>
        <div className="header-actions">
          <form className="header-search" onSubmit={(event) => { event.preventDefault(); setCatalogPage(1); document.getElementById("catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
            <input type="search" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Busca stitch, navidad, halloween…" aria-label="Buscar productos" />
            <button type="submit" aria-label="Buscar">⌕</button>
          </form>
          <button className="icon-button cart" aria-label={`Abrir carrito con ${cart} productos`} onClick={() => setCartOpen(true)}>
            🛒<em>{cart}</em>
          </button>
        </div>
        {menuOpen && <div className="drawer-layer"><button className="drawer-backdrop" aria-label="Cerrar categorías" onClick={closeMobileMenu} /><nav id="mobile-category-drawer" className="category-drawer" aria-label="Categorías"><div className="drawer-head"><div><small>Explora la tienda</small><strong>Categorías</strong></div><button aria-label="Cerrar categorías" onClick={closeMobileMenu}>×</button></div><form className="drawer-search" onSubmit={(event) => { event.preventDefault(); setProductSearch(menuSearch); setCatalogPage(1); closeMobileMenu(); document.getElementById("catalogo")?.scrollIntoView({behavior:"smooth"}); }}><label htmlFor="home-drawer-search">Buscar productos o categorías</label><div><input id="home-drawer-search" type="search" value={menuSearch} onChange={(event) => setMenuSearch(event.target.value)} placeholder="¿Qué molde buscas?" autoComplete="off"/><button type="submit" aria-label="Buscar productos">⌕</button></div></form><MobileCategoryAccordions categories={visibleMenuCategories} linkCategories={orderedCategories} navigation={navigationConfig} close={closeMobileMenu} />{!visibleMenuCategories.length && <p className="drawer-search-empty">No hay categorías con ese nombre. Presiona buscar para revisar los productos.</p>}</nav></div>}
      </header>
      <CartDrawer open={cartOpen} onClose={closeCart} />

      <section id="inicio" className="hero hero-with-reels">
        <div
          className="hero-image"
          style={{ "--hero-desktop": heroBannerUrl ? `url(${heroBannerUrl})` : "none", "--hero-mobile": heroMobileBannerUrl ? `url(${heroMobileBannerUrl})` : heroBannerUrl ? `url(${heroBannerUrl})` : "none" } as React.CSSProperties}
          role="img"
          aria-label="Moldes y galletas decoradas sobre el banner principal"
        />
        <div className="hero-with-reels-inner shell">
          <div className="hero-content">
            <p className="eyebrow">{heroContent.eyebrow}</p>
            <h1>{heroContent.title}</h1>
            <p className="hero-copy">{heroContent.subtitle}</p>
            <div className="hero-buttons">
              <button className="button primary" type="button" onClick={showCatalog}>{heroContent.primaryButton} <span>→</span></button>
              <a
                className="button secondary"
                href={createWhatsappUrl(whatsappNumber)}
                onClick={() => trackWhatsappClick("portada")}
                target="_blank"
                rel="noreferrer"
              >
                {heroContent.secondaryButton} <span>→</span>
              </a>
            </div>
          </div>
          <HeroReels />
        </div>
      </section>

      {seasonalCategory && seasonalProducts.length > 0 && (MOSTRAR_SECCIONES_NAVIDAD || !/navidad/i.test(seasonalCategory.name)) && (
        <section className="category-carousel-section seasonal-section" aria-labelledby="seasonal-title">
          <div className="shell category-carousel-heading">
            <div>
              <p className="eyebrow">Tus cortadores favoritos</p>
              <h2 id="seasonal-title">{displayCategory(seasonalCategory.name)}</h2>
            </div>
          </div>
          <div className="category-carousel-frame shell">
            <div className="category-carousel-controls side-controls">
              <button type="button" aria-label="Ver productos anteriores" onClick={() => moveCarousel(seasonalCarouselRef.current, -420)}>←</button>
              <button type="button" aria-label="Ver más productos" onClick={() => moveCarousel(seasonalCarouselRef.current, 420)}>→</button>
            </div>
            <div className="category-carousel seasonal-carousel continuous-carousel" ref={seasonalCarouselRef} aria-label={`Productos de ${displayCategory(seasonalCategory.name)}`}>
              {[0, 1, 2].flatMap((copy) => seasonalProducts.map((product, index) => <Link className="category-carousel-card" data-carousel-copy={index === 0 ? copy : undefined} aria-hidden={copy !== 1} tabIndex={copy === 1 ? undefined : -1} key={`${copy}-${product.id}`} href={`/producto/${product.slug}`}><picture><img src={product.image_url} alt={product.name} loading="lazy" /></picture><strong>{product.name}</strong><small>Ver producto →</small></Link>))}
            </div>
          </div>
        </section>
      )}

      {MOSTRAR_SECCIONES_NAVIDAD && gingerProducts.length > 0 && (
        <section className="category-carousel-section ginger-section" aria-labelledby="ginger-title">
          <div className="shell category-carousel-heading">
            <div>
              <p className="eyebrow">Especial de Navidad</p>
              <h2 id="ginger-title">Casitas y galletas de jengibre</h2>
            </div>
          </div>
          <div className="category-carousel-frame shell">
            <div className="category-carousel-controls side-controls">
              <button type="button" aria-label="Ver productos anteriores de jengibre" onClick={() => moveCarousel(gingerCarouselRef.current, -420)}>←</button>
              <button type="button" aria-label="Ver más productos de jengibre" onClick={() => moveCarousel(gingerCarouselRef.current, 420)}>→</button>
            </div>
            <div className="category-carousel continuous-carousel" ref={gingerCarouselRef} aria-label="Productos de jengibre">
              {[0, 1, 2].flatMap((copy) => gingerProducts.map((product, index) => <Link className="category-carousel-card" data-carousel-copy={index === 0 ? copy : undefined} aria-hidden={copy !== 1} tabIndex={copy === 1 ? undefined : -1} key={`${copy}-${product.id}`} href={`/producto/${product.slug}`}><picture><img src={product.image_url} alt={product.name} loading="lazy" /></picture><strong>{product.name}</strong><small>Ver producto →</small></Link>))}
            </div>
          </div>
        </section>
      )}

      {categoryFeatureBanners.some((banner) => banner.imageUrl && banner.categoryId) && (
        <section className="category-feature-stack shell" aria-label="Categorías destacadas">
          {categoryFeatureBanners.map((banner, index) => {
            const category = catalogCategories.find((item) => item.id === banner.categoryId);
            if (!category || !banner.imageUrl) return null;
            const products = allProducts.filter((product) => product.image_url && product.product_categories?.some((link) => link.category_id === category.id));
            return <FeaturedCategoryBanner banner={banner} category={category} products={products} key={`${banner.categoryId}-${index}`} />;
          })}
        </section>
      )}

      {collectionSections.map(section => <CollectionCarousel key={section.id} id={section.id} title={section.title} eyebrow={section.eyebrow} categories={section.categories} categoryImage={categoryImage} mobileImages={categoryMobileBannerUrls} />)}

      <section className="all-categories-section shell" aria-labelledby="all-categories-title">
        <p className="eyebrow">TODAS LAS COLECCIONES</p><h2 id="all-categories-title">Encuentra tu molde perfecto</h2>
        <div className="all-categories-grid">{visibleCollectionCategories.map((category) => { const image = categoryImage(category); return <Link key={category.id} href={categoryHref(category.slug)}><span>{image ? <picture>{categoryMobileBannerUrls[category.id] && <source media="(max-width: 650px)" srcSet={categoryMobileBannerUrls[category.id]} />}<img src={image} alt="" loading="lazy" decoding="async" /></picture> : <b>♡</b>}</span><strong>{displayCategory(category.name)}</strong></Link>; })}</div>
        {collectionCategories.length > COLLECTIONS_PREVIEW && <button type="button" className="all-categories-toggle" aria-expanded={showAllCollections} onClick={() => setShowAllCollections((value) => !value)}>{showAllCollections ? "Ver menos colecciones" : `Ver todas las colecciones (${collectionCategories.length})`}</button>}
      </section>

      <InstagramFeed profileUrl={instagramUrl} />

      <section id="catalogo" className="section catalog-section shell">
        <p className="eyebrow catalog-eyebrow">CATÁLOGO COMPLETO</p>
        <h2>Todos nuestros moldes</h2>
        <div className="title-line" />
        <div className="catalog-filters">
          <label className="catalog-search"><span>Buscar</span><input ref={searchInputRef} id="catalog-search-input" type="search" value={productSearch} onChange={(event) => { setProductSearch(event.target.value); setCatalogPage(1); }} placeholder="Nombre del molde…" /></label>
          <label><span>Categoría</span><select value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setCatalogPage(1); }}><option value="">Todas las categorías</option>{publicCategories.map((category) => <option key={category.id} value={category.slug}>{displayCategory(category.name)}</option>)}</select></label>
          <label><span>Ordenar</span><select value={productSort} onChange={(event) => { setProductSort(event.target.value); setCatalogPage(1); }}><option value="popular">Más populares</option><option value="name-asc">Nombre A–Z</option><option value="name-desc">Nombre Z–A</option><option value="price-asc">Precio menor a mayor</option><option value="price-desc">Precio mayor a menor</option></select></label>
          <button type="button" onClick={() => setCatalogPage(1)}>Buscar</button>
        </div>
        <p className="catalog-count">{filteredProducts.length} {filteredProducts.length === 1 ? "producto" : "productos"}</p>
        <div className="product-grid">
          {pageProducts.map((product, productIndex) => {
            return <article className="product-card" data-reveal data-reveal-delay={String((productIndex % 5) * 60)} key={product.id}>
              <Link className={`product-photo ${product.image_url ? "has-product-image" : ""}`} href={`/producto/${product.slug}`} aria-label={`Ver ${product.name}`}>
                {product.image_url && <img src={product.image_url} alt="" loading={productIndex < 4 ? "eager" : "lazy"} decoding="async" />}
                {product.featured && <span className="tag">favorito</span>}
              </Link>
              <div className="product-info">
                <div><h3><Link href={`/producto/${product.slug}`}>{product.name}</Link></h3><strong>{product.price ? currency.format(product.price) : "Consultar"}</strong></div>
                <Link className="product-buy" href={`/producto/${product.slug}`} aria-label={`Comprar ${product.name}`}>Comprar</Link>
              </div>
            </article>;
          })}
        </div>
        {filteredProducts.length > 0 ? <nav className="catalog-pagination" aria-label="Páginas del catálogo"><button type="button" disabled={catalogPage === 1} onClick={() => goToCatalogPage(catalogPage - 1)}>← Anterior</button><span>Página <b>{catalogPage}</b> de {pageCount}</span><button type="button" disabled={catalogPage === pageCount} onClick={() => goToCatalogPage(catalogPage + 1)}>Siguiente →</button></nav> : <div className="catalog-loader"><span>No encontramos productos con estos filtros.</span></div>}
      </section>

      <section className="values">
        <div className="shell value-grid">
          <div><span><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3.5 17.6 9l5.4 1.6-5.4 1.6-1.6 5.4-1.6-5.4L9 10.6 14.4 9 16 3.5Z"/><path d="m24.5 17 .9 3.1 3.1.9-3.1.9-.9 3.1-.9-3.1-3.1-.9 3.1-.9.9-3.1ZM7.5 18l1.1 3.9 3.9 1.1-3.9 1.1L7.5 28l-1.1-3.9L2.5 23l3.9-1.1L7.5 18Z"/></svg></span><p>Diseños únicos<br/><b>y originales</b></p></div>
          <div><span><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3.5 20 6l4.7.2.2 4.7 2.6 4-2.6 4 .2 4.7-4.7.2-4 2.6-4-2.6-4.7-.2-.2-4.7-2.6-4 2.6-4-.2-4.7L12 6l4-2.5Z"/><path d="m11.5 16 3 3 6-6"/></svg></span><p>Materiales de alta<br/><b>calidad y duraderos</b></p></div>
          <div><span><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4.5c-2.8 4.1-6.5 8.3-6.5 13a6.5 6.5 0 0 0 13 0c0-4.7-3.7-8.9-6.5-13Z"/><path d="M21.5 5.5 22.6 9l3.4 1-3.4 1-1.1 3.5-1-3.5-3.5-1 3.5-1 1-3.5Z"/><path d="M12.7 18.5a3.5 3.5 0 0 0 3.3 2.8"/></svg></span><p>Fáciles de usar y<br/><b>fáciles de limpiar</b></p></div>
          <div><span><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27S5 20.6 5 12.7A6.2 6.2 0 0 1 16 8.8a6.2 6.2 0 0 1 11 3.9C27 20.6 16 27 16 27Z"/><path d="M16 11.5v8M12 15.5h8"/></svg></span><p>Hechos para inspirar<br/><b>tus creaciones</b></p></div>
        </div>
      </section>

      <ClientasFelices />

      {showBackToTop && <button className="back-to-top" type="button" onClick={returnToTop} aria-label="Volver al inicio"><span aria-hidden="true">↑</span> Subir</button>}
    </main>
  );
}
