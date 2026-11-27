import type { Metadata } from "next";

import { CmsPageView, generateCmsMetadata } from "@/components/storefront/cms-page-view";
import { SellerInfo } from "@/components/storefront/seller-info";

export async function generateMetadata(): Promise<Metadata> {
  return generateCmsMetadata("on-bilgilendirme", "Ön Bilgilendirme Formu");
}

export default function Page() {
  return <CmsPageView slug="on-bilgilendirme" before={<SellerInfo />} />;
}
