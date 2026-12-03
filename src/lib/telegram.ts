import { SITE } from "@/config/site";

export function buildTelegramLink(
  productName: string,
  weight: string,
  price: number | null,
  productUrl?: string,
): string {
  const message = [
    `Ciao, ti contatto per ➡️ ${productName.trim()}`,
    `Taglio: ${weight} 🔥`,
    price === null ? "Prezzo: IN PRIVATO" : `Prezzo: €${price} 😉`,
  ].join("\n");

  return `${SITE.telegramUrl}?text=${encodeURIComponent(message)}`;
}