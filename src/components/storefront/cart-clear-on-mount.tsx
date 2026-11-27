"use client";

import { useEffect } from "react";

import { clearCart } from "@/lib/cart";

/**
 * Kart ödemesi başarıyla döndüğünde sepeti temizler. Sepet, ödeme sayfasına
 * gitmeden önce temizlenemez: kullanıcı ödemeyi yarıda bırakırsa sepetini
 * kaybetmemelidir.
 */
export function CartClearOnMount({ active }: { active: boolean }) {
  useEffect(() => {
    if (active) clearCart();
  }, [active]);

  return null;
}
