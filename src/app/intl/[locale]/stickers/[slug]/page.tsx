import { catalogItemMeta, catalogItem, type CatalogParams } from "@/components/skins/LocalizedCatalog";

export const revalidate = 1800;
export const generateMetadata = (props: CatalogParams) => catalogItemMeta("sticker", props);
export default function Page(props: CatalogParams) { return catalogItem("sticker", props); }
