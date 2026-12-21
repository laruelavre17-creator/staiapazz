import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Play,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import {
  CATEGORIES,
  SITE,
  type CategoryId,
  type PriceTier,
  type Product,
} from "@/config/site";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buildTelegramLink } from "@/lib/telegram";

type FilterId = "all" | CategoryId;
type SortId = "default" | "name" | "recent";
type CatalogProduct = Product & {
  categoryId: string;
  categoryName: string;
  categoryDescription: string;
};

const products: CatalogProduct[] = CATEGORIES.flatMap((category) =>
  category.products.map((product) => ({
    ...product,
    categoryId: category.id,
    categoryName: category.name,
    categoryDescription: category.description,
  })),
);

const getStartingPrice = (product: CatalogProduct) =>
  product.tiers.reduce<number | null>((minimum, tier) => {
    if (tier.price === null) return minimum;
    return minimum === null ? tier.price : Math.min(minimum, tier.price);
  }, null);

const getOfferTier = (
  product: CatalogProduct,
): (PriceTier & { price: number; originalPrice: number }) | undefined => {
  if (product.id !== "plasma-static") return undefined;

  return product.tiers.find(
    (tier): tier is PriceTier & { price: number; originalPrice: number } =>
      tier.weight === "5 g" &&
      typeof tier.price === "number" &&
      typeof tier.originalPrice === "number",
  );
};

const getProductLink = (product?: CatalogProduct, weight?: string) => {
  if (!product) {
    return SITE.telegramUrl;
  }

  const productName = product.name.trim();
  const selectedTier = product.tiers.find((tier) => tier.weight === weight);
  if (!selectedTier) {
    return SITE.telegramUrl;
  }

  const locationOrigin =
    typeof window !== "undefined" && window.location ? window.location.origin : "";
  const productPath = productName ? `${locationOrigin}/#${product.id}` : "";

  return buildTelegramLink(
    productName,
    selectedTier.weight,
    selectedTier.price,
    productPath || undefined,
  );
};

function ProductMedia({
  product,
  large = false,
  paused = false,
}: {
  product: CatalogProduct;
  large?: boolean;
  paused?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const isIntersectingRef = useRef(false);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const playVideo = () => {
      if (!isIntersectingRef.current || paused || videoError) return;

      video.defaultPlaybackRate = 1;
      video.playbackRate = 1;
      void video.play().catch((error: unknown) => {
        if (
          error instanceof DOMException &&
          (error.name === "NotAllowedError" || error.name === "AbortError")
        ) {
          return;
        }
        console.error(`Unable to play video for "${product.name}".`, error);
      });
    };
    const handleLoadedData = () => playVideo();
    const observer = new IntersectionObserver(
      ([entry]) => {
        isIntersectingRef.current = entry.isIntersecting;
        if (entry.isIntersecting) playVideo();
        else video.pause();
      },
      { rootMargin: "120px 0px", threshold: 0.01 },
    );

    video.addEventListener("loadeddata", handleLoadedData);
    observer.observe(video);
    return () => {
      video.removeEventListener("loadeddata", handleLoadedData);
      observer.disconnect();
      video.pause();
    };
  }, [paused, product.name, videoError]);

  return (
    <div className={`product-media${large ? " product-media-large" : ""}`}>
      {product.video && !videoError ? (
        <video
          ref={videoRef}
          src={product.video}
          loop
          muted
          playsInline
          controls={large}
          preload="metadata"
          onLoadedMetadata={(event) => {
            event.currentTarget.defaultPlaybackRate = 1;
            event.currentTarget.playbackRate = 1;
          }}
          onError={(event) => {
            setVideoError(true);
            console.error(`Unable to load video for "${product.name}".`, event.currentTarget.error);
          }}
          aria-label={`Video del prodotto ${product.name}`}
        />
      ) : product.image ? (
        <img src={product.image} alt={product.name} loading="lazy" />
      ) : videoError ? (
        <div
          className="product-placeholder product-video-error"
          role="img"
          aria-label={`Video non disponibile per ${product.name}`}
        >
          <ShieldCheck aria-hidden="true" />
          <span>Video non disponibile</span>
        </div>
      ) : (
        <div className="product-placeholder" aria-hidden="true">
          <ShieldCheck />
        </div>
      )}
      {!large && (
        <span className="media-play-indicator" aria-hidden="true">
          <Play fill="currentColor" />
        </span>
      )}
    </div>
  );
}

export function CatalogSection() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [sort, setSort] = useState<SortId>("default");
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct | null>(null);
  const [selectedWeight, setSelectedWeight] = useState("");

  const visibleProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("it");
    const filtered = products.filter((product) => {
      const searchableText = [
        product.name,
        product.description,
        product.categoryName,
        product.categoryDescription,
        ...product.tiers.flatMap((tier) => [
          tier.weight,
          tier.price === null ? "in privato" : String(tier.price),
        ]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("it");
      const matchesQuery =
        !normalizedQuery || searchableText.includes(normalizedQuery);
      const matchesCategory = CATEGORIES.some(
        (category) => category.id === filter && product.categoryId === category.id,
      );
      return matchesQuery && (filter === "all" || matchesCategory);
    });

    if (sort === "name") {
      return filtered.sort((a, b) => a.name.localeCompare(b.name, "it"));
    }

    if (sort === "recent") {
      return filtered.sort(
        (a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? "") || 0,
      );
    }

    return filtered;
  }, [filter, query, sort]);

  const groups = useMemo(
    () =>
      CATEGORIES.map((category) => ({
        category,
        items: visibleProducts.filter((product) => product.categoryId === category.id),
      })).filter((group) => group.items.length > 0),
    [visibleProducts],
  );
  const selectedTier = selectedProduct?.tiers.find((tier) => tier.weight === selectedWeight);

  const openProduct = (product: CatalogProduct) => {
    setSelectedProduct(product);
    setSelectedWeight(product.tiers[0]?.weight ?? "");
  };

  return (
    <section id="catalogo" className="catalog-section page-section" aria-labelledby="catalog-title">
      <div className="section-heading reveal">
        <div>
          <p className="eyebrow">
            <span /> IL MENU
          </p>
          <h2 id="catalog-title">
            MENU <span>ATTUALE</span>
          </h2>
        </div>
        <span className="catalog-count">
          <span className="status-dot status-dot-green" />
          {visibleProducts.length} NEL CATALOGO
        </span>
      </div>

      <div className="catalog-tools reveal">
        <label className="search-field">
          <Search aria-hidden="true" />
          <span className="sr-only">Cerca nel catalogo</span>
          <input
            type="search"
            placeholder="Cerca prodotto..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="clear-search" onClick={() => setQuery("")}>
              Cancella
            </button>
          )}
        </label>

        <div className="filter-bar" role="group" aria-label="Filtra per categoria">
          <SlidersHorizontal aria-hidden="true" />
          <button
            type="button"
            className={`filter-chip${filter === "all" ? " is-active" : ""}`}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            🌐 TUTTI
          </button>
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              className={`filter-chip${filter === category.id ? " is-active" : ""}`}
              aria-pressed={filter === category.id}
              aria-label={`Filtra per categoria ${category.name}`}
              onClick={() => setFilter(filter === category.id ? "all" : category.id)}
            >
              {category.id}
            </button>
          ))}
        </div>

        <label className="sort-field">
          <ArrowUpDown aria-hidden="true" />
          <span>ORDINA</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as SortId)}>
            <option value="default">PREDEFINITO</option>
            <option value="name">A–Z</option>
            <option value="recent">RECENTI</option>
          </select>
        </label>
      </div>

      {groups.length > 0 ? (
        <div className="category-groups">
          {groups.map(({ category, items }) => (
            <section
              key={category.id}
              id={`categoria-${category.id}`}
              className="category-group"
              aria-labelledby={`categoria-titolo-${category.id}`}
            >
              <div className="section-heading category-heading">
                <div>
                  <p className="eyebrow">
                    <span /> {category.description}
                  </p>
                  <h2 id={`categoria-titolo-${category.id}`}>
                    {category.name} <span>{items.length}</span>
                  </h2>
                </div>
              </div>

              <div className="product-grid">
                {items.map((product, index) => {
                  const startingPrice = getStartingPrice(product);
                  const offerTier = getOfferTier(product);

                  return (
                    <article
                      key={product.id}
                      className="product-card"
                      style={{ animationDelay: `${Math.min(index, 5) * 90}ms` }}
                    >
                      <button
                        type="button"
                        className="product-image-button"
                        onClick={() => openProduct(product)}
                        aria-label={`Apri ${product.name}`}
                      >
                        <ProductMedia product={product} paused={selectedProduct !== null} />
                        <span
                          className={`availability-badge${offerTier ? " product-offer-badge" : ""}`}
                        >
                          {offerTier ? "OFFERTA" : "DISPONIBILE"}
                        </span>
                      </button>
                      <div className="product-card-body">
                        <div className="product-category">{product.categoryName}</div>
                        <h3>{product.name}</h3>
                        <p>{product.description ?? product.categoryDescription}</p>
                        <div className="product-card-bottom">
                          <span className="product-price">
                            {startingPrice === null ? (
                              "IN PRIVATO"
                            ) : (
                              <>
                                DA <strong>€{startingPrice}</strong>
                              </>
                            )}
                            {offerTier && (
                              <span className="product-offer-price">
                                <span>{offerTier.weight}</span>
                                <s className="offer-original-price">€{offerTier.originalPrice}</s>
                                <strong>€{offerTier.price}</strong>
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            className="product-select"
                            onClick={() => openProduct(product)}
                          >
                            SCEGLI <span aria-hidden="true">↗</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="empty-catalog" role="status">
          <Search aria-hidden="true" />
          <h3>Nessun prodotto trovato</h3>
          <p>
            Non ci sono prodotti corrispondenti a questa ricerca o categoria nel catalogo attuale.
          </p>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
          >
            Mostra tutti i prodotti
          </button>
        </div>
      )}

      <Dialog
        open={selectedProduct !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedProduct(null);
        }}
      >
        {selectedProduct && (
          <DialogContent className="product-dialog">
            <ProductMedia product={selectedProduct} large />
            <div className="product-dialog-details">
              <DialogHeader>
                <div className="product-dialog-meta">
                  <span className="product-category">{selectedProduct.categoryName}</span>
                  {getOfferTier(selectedProduct) && (
                    <span className="modal-offer-badge">OFFERTA</span>
                  )}
                </div>
                <DialogTitle>{selectedProduct.name}</DialogTitle>
                <DialogDescription className="product-description">
                  {selectedProduct.description ?? selectedProduct.categoryDescription}
                </DialogDescription>
              </DialogHeader>

              <label className="variant-field">
                <span>Seleziona il taglio</span>
                <select
                  value={selectedWeight}
                  onChange={(event) => setSelectedWeight(event.target.value)}
                >
                  {selectedProduct.tiers.map((tier) => (
                    <option key={tier.weight} value={tier.weight}>
                      {tier.weight} — {tier.price === null ? "IN PRIVATO" : `€${tier.price}`}
                    </option>
                  ))}
                </select>
                {selectedTier &&
                  selectedTier.originalPrice != null &&
                  selectedTier.price !== null && (
                    <span className="selected-offer-price" aria-live="polite">
                      <span>{selectedTier.weight}</span>
                      <s className="offer-original-price">€{selectedTier.originalPrice}</s>
                      <strong>€{selectedTier.price}</strong>
                    </span>
                  )}
              </label>

              <div className="modal-price-list">
                {selectedProduct.tiers.map((tier) => (
                  <button
                    type="button"
                    key={tier.weight}
                    className={selectedWeight === tier.weight ? "is-selected" : ""}
                    onClick={() => setSelectedWeight(tier.weight)}
                  >
                    <span>{tier.weight}</span>
                    <strong
                      className={
                        tier.originalPrice != null && tier.price !== null
                          ? "modal-offer-price"
                          : undefined
                      }
                    >
                      {tier.price === null ? (
                        "IN PRIVATO"
                      ) : tier.originalPrice != null ? (
                        <>
                          <s className="offer-original-price">€{tier.originalPrice}</s>
                          <span>€{tier.price}</span>
                        </>
                      ) : (
                        `€${tier.price}`
                      )}
                    </strong>
                  </button>
                ))}
              </div>

              <a
                className="primary-action modal-telegram"
                href={getProductLink(selectedProduct, selectedWeight)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Send aria-hidden="true" />
                CONTINUA SU TELEGRAM
              </a>
              <p className="availability-note">
                <ShieldCheck aria-hidden="true" />
                Modalità di ritiro da confermare con lo staff.
              </p>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <p className="catalog-note reveal">
        I prezzi e i tagli mostrati sono quelli attualmente presenti nel catalogo. Contatta lo staff
        per confermare la disponibilità.
      </p>
    </section>
  );
}