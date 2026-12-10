import { SaveSite } from "@/components/favorites/SaveSite";
import { pageMeta } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { favoritesCatalog } from "@/lib/favorites";
import { FavoritesManager } from "@/components/favorites/FavoritesManager";

// Personal and empty for crawlers: never indexed, not in the sitemap.
export const metadata = pageMeta({ title: "Your favorites", description: "Your starred CS2Police tools, maps and categories, plus the tools you used recently in this browser.", path: "/favorites", noindex: true });

export default function FavoritesPage() {
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Favorites" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Your shortcuts</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">Your favorites</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Star tools, maps and tool categories to keep them one click away. Reorder them with the arrow buttons.</p>
      </header>
      <div className="mt-5 max-w-3xl"><SaveSite /></div>
      <div className="mt-8 max-w-4xl"><FavoritesManager catalog={favoritesCatalog()} /></div>
    </div>
  );
}
