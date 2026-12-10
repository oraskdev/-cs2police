import { hubMeta, catalogHub, type HubParams } from "@/components/skins/LocalizedCatalog";

export const revalidate = 600;
export const generateMetadata = (props: HubParams) => hubMeta("skin", props);
export default function Page(props: HubParams) { return catalogHub("skin", props); }
