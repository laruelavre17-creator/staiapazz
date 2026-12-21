import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  CheckCircle2,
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

function ProductMedia({ product, large = false }: { product: CatalogProduct; large?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          void video.play().catch((error: unknown) => {
            if (
              error instanceof DOMException &&
              (error.name === "NotAllowedError" || error.name === "AbortError")
            ) {
              return;
            }
            console.error(`Unable to play video for "${product.name}".`, error);
          });
        } else {
          video.pause();
        }
      },
      { rootMargin: "120px 0px", threshold: 0.01 },
    );

    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [product.name]);

  return (
    <div className={`product-media${large ? " product-media-large" : ""}`}>
      {product.video ? (
        <video
          ref={videoRef}
          src={product.video}
          loop
          muted
          playsInline
          controls={large}
          preload={large ? "metadata" : "none"}
          aria-label={`Video del prodotto ${product.name}`}
        />
      ) : product.image ? (
        <img src={product.image} alt={product.name} loading="lazy" />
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
      const matchesQuery =
        !normalizedQuery ||
        `${product.name} ${product.categoryName} ${product.categoryDescription}`
          .toLocaleLowerCase("it")
          .includes(normalizedQuery);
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
                {items.map((product, index) => (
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
                      <ProductMedia product={product} />
                      <span className="availability-badge">
                        <CheckCircle2 aria-hidden="true" /> DISPONIBILE
                      </span>
                    </button>
                    <div className="product-card-body">
                      <div className="product-category">{product.categoryName}</div>
                      <h3>{product.name}</h3>
                      <p>{product.categoryDescription}</p>
                      <div className="product-card-bottom">
                        <span className="product-price">
                          DA{" "}
                          <strong>
                            €
                            {Math.min(
                              ...product.tiers
                                .filter(
                                  (tier): tier is PriceTier & { price: number } =>
                                    tier.price !== null,
                                )
                                .map((tier) => tier.price),
                            )}
                          </strong>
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
                ))}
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
                <span className="product-category">{selectedProduct.categoryName}</span>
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
                    <strong>{tier.price === null ? "IN PRIVATO" : `€${tier.price}`}</strong>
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
                Disponibilità e modalità di ritiro da confermare con lo staff.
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