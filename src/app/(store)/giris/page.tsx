import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getVerifiedCustomer } from "@/lib/customer-auth";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { getConfiguredSiteOrigin } from "@/lib/site-url";
import { LoginForm } from "@/components/storefront/customer-auth-forms";

export const metadata: Metadata = {
  title: "Giriş Yap",
  robots: { index: false },
};

type LoginPageProps = {
  searchParams: Promise<{ redirect?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { redirect: redirectTo } = await searchParams;
  if (await getVerifiedCustomer()) redirect("/hesabim");

  // Yalnızca aynı origin'e çözümlenen göreli yollar kabul edilir (ters bölü
  // ve "//" baypası dahil açık yönlendirme engellenir).
  const safeRedirect =
    safeRedirectPath(redirectTo, getConfiguredSiteOrigin() ?? "https://internal.invalid") ??
    undefined;

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6 md:py-20">
      <div className="text-center">
        <h1 className="font-heading text-3xl font-medium sm:text-4xl">Giriş Yap</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Siparişlerinizi görüntülemek için hesabınıza giriş yapın.
        </p>
      </div>
      <div className="mt-10">
        <LoginForm redirectTo={safeRedirect} />
      </div>
      <p className="mt-8 border-t border-border pt-6 text-center text-sm text-muted-foreground">
        Üye olmadan da{" "}
        <a href="/sepet" className="text-foreground underline underline-offset-4">
          sipariş verebilirsiniz
        </a>
        .
      </p>
    </div>
  );
}
