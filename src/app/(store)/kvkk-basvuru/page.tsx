import type { Metadata } from "next";

import { CmsPageView, generateCmsMetadata } from "@/components/storefront/cms-page-view";
import { ContactSection } from "@/components/storefront/contact-section";
import { SellerInfo } from "@/components/storefront/seller-info";

export async function generateMetadata(): Promise<Metadata> {
  return generateCmsMetadata("kvkk-basvuru", "KVKK İlgili Kişi Başvuru Formu");
}

export default function Page() {
  return (
    <CmsPageView
      slug="kvkk-basvuru"
      before={
        <>
          <SellerInfo />
          <ContactSection />
        </>
      }
    />
  );
}
