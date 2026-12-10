import { hubMeta, catalogHub, type HubParams } from "@/components/skins/LocalizedCatalog";

export const revalidate = 600;
export const generateMetadata = (props: HubParams) => hubMeta("sticker", props);
export default function Page(props: HubParams) { return catalogHub("sticker", props); }
