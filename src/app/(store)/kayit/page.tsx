import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getVerifiedCustomer } from "@/lib/customer-auth";
import { RegisterForm } from "@/components/storefront/customer-auth-forms";

export const metadata: Metadata = {
  title: "Üye Ol",
  robots: { index: false },
};

export default async function RegisterPage() {
  if (await getVerifiedCustomer()) redirect("/hesabim");

  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6 md:py-20">
      <div className="text-center">
        <h1 className="font-heading text-3xl font-medium sm:text-4xl">Üye Ol</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Hesap oluşturarak siparişlerinizi tek yerden takip edebilirsiniz. Üyelik
          zorunlu değildir; üye olmadan da sipariş verebilirsiniz.
        </p>
      </div>
      <div className="mt-10">
        <RegisterForm />
      </div>
    </div>
  );
}
