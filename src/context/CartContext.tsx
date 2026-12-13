'use client';

import React, { createContext, useContext, useReducer, useEffect, useRef, useState } from 'react';
import { CartItem, CartAction, Product } from '@/types';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { supabase } from '@/lib/supabase';
import { hasApprovedPrice } from '@/lib/pricing';

type LiveRow = { id: string; price: number | null; price_egp: number | null; stock: number | null; stock_count: number | null; needs_price: boolean | null; price_strategy: string | null; has_variants: boolean | null };
type LiveVariantRow = { id: string; product_id: string; price: number | null; stock: number | null };
type LiveRows = { products: Map<string, LiveRow>; variants: Map<string, LiveVariantRow> };

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  total: number;
  hydrated: boolean;
  addItem: (product: Product, quantity?: number, options?: { cartKey?: string; variantId?: string; variantLabel?: string }) => void;
  removeItem: (productId: string, cartKey?: string) => void;
  updateQuantity: (productId: string, quantity: number, cartKey?: string) => void;
  clearCart: () => void;
}

function getCartKey(item: CartItem) {
  return item.cartKey ?? item.product.id;
}

const CartContext = createContext<CartContextValue | null>(null);

function cartReducer(state: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case 'LOAD_CART':
      return action.items;

    case 'ADD_ITEM': {
      const qty = action.quantity ?? 1;
      const nextCartKey = action.cartKey ?? action.product.id;
      const existing = state.find((i) => getCartKey(i) === nextCartKey);
      // For a color line, product.stockCount holds that color's stock (set by the product page).
      const cap = Math.max(0, Number(action.product.stockCount ?? 0));
      if (existing) {
        return state.map((i) =>
          getCartKey(i) === nextCartKey
            ? { ...i, quantity: Math.min(i.quantity + qty, Math.max(cap, i.quantity)) }
            : i,
        );
      }
      return [...state, {
        product: sanitizeProductForPublic(action.product),
        quantity: qty,
        cartKey: nextCartKey,
        variantId: action.variantId,
        variantLabel: action.variantLabel,
      }];
    }

    case 'REMOVE_ITEM':
      return state.filter((i) => getCartKey(i) !== (action.cartKey ?? action.productId));

    case 'UPDATE_QUANTITY':
      if (action.quantity <= 0) {
        return state.filter((i) => getCartKey(i) !== (action.cartKey ?? action.productId));
      }
      return state.map((i) =>
        getCartKey(i) === (action.cartKey ?? action.productId) ? { ...i, quantity: action.quantity } : i,
      );

    case 'CLEAR_CART':
      return [];

    case 'SYNC_LIVE': {
      // Refresh price and stock from the database; lines for products (or colors) no longer published are dropped.
      const live = action.rows as LiveRows;
      return state.flatMap((i) => {
        const r = live.products.get(i.product.id);
        if (!r) return [];
        const v = i.variantId ? live.variants.get(i.variantId) : undefined;
        if (i.variantId && (!v || v.product_id !== i.product.id)) return [];
        // The product is now sold in colors (e.g. merged after this line was added): a line without a color can no
        // longer be ordered, so drop it rather than let checkout fail; the shopper picks a color again.
        if (!i.variantId && r.has_variants === true) return [];
        const stock = Math.max(0, Number(v ? v.stock ?? 0 : r.stock_count ?? r.stock ?? 0));
        const price = Number((v && Number(v.price) > 0 ? v.price : null) ?? r.price ?? r.price_egp ?? 0);
        const product = { ...i.product, price, priceEGP: price, stockCount: stock, inStock: stock > 0,
          needsPrice: r.needs_price === true, priceStrategy: r.price_strategy ?? undefined };
        return [{ ...i, product, quantity: stock > 0 ? Math.min(i.quantity, stock) : i.quantity }];
      });
    }

    default:
      return state;
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, dispatch] = useReducer(cartReducer, []);
  const [hydrated, setHydrated] = useState(false);

  // didLoad tracks whether the initial localStorage read has completed.
  // The persist effect (declared FIRST) checks this ref so it skips the
  // very first run — preventing it from overwriting localStorage with []
  // before the load effect has had a chance to restore the saved cart.
  const didLoad = useRef(false);

  // ① Persist — declared first so it runs first after each render.
  //    On the initial render, didLoad is still false → we skip.
  //    On every subsequent render (after load), we write.
  useEffect(() => {
    if (!didLoad.current) return;
    try {
      localStorage.setItem('cart', JSON.stringify(items));
    } catch {
      // ignore storage quota / private-mode errors
    }
  }, [items]);

  // ② Load — declared second, runs second on first mount.
  //    Sets didLoad = true so future persist runs are allowed.
  useEffect(() => {
    try {
      const saved = localStorage.getItem('cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.map((item: CartItem) => ({
            ...item,
            product: sanitizeProductForPublic(item.product),
          }));
          dispatch({ type: 'LOAD_CART', items: cleaned });
        }
      }
    } catch {
      // ignore corrupt storage data
    }
    didLoad.current = true;
    setHydrated(true);
  }, []);

  // ③ Re-check saved lines against live price and stock once per page load.
  const synced = useRef(false);
  useEffect(() => {
    if (!hydrated || synced.current) return;
    const ids = Array.from(new Set(items.map((i) => i.product.id))).filter(Boolean).slice(0, 100);
    const variantIds = Array.from(new Set(items.map((i) => i.variantId).filter((v): v is string => Boolean(v)))).slice(0, 100);
    synced.current = true;
    if (!ids.length) return;
    void Promise.all([
      supabase.from('products').select('id,price,price_egp,stock,stock_count,needs_price,price_strategy,has_variants').in('id', ids),
      variantIds.length
        ? supabase.from('product_variants').select('id,product_id,price,stock').in('id', variantIds).eq('is_active', true)
        : Promise.resolve({ data: [] as LiveVariantRow[], error: null }),
    ]).then(([productsRes, variantsRes]) => {
      if (productsRes.error || !productsRes.data || variantsRes.error) return;
      dispatch({
        type: 'SYNC_LIVE',
        rows: {
          products: new Map((productsRes.data as LiveRow[]).map((r) => [r.id, r])),
          variants: new Map(((variantsRes.data ?? []) as LiveVariantRow[]).map((r) => [r.id, r])),
        },
      });
    });
  }, [hydrated, items]);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const total = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const addItem = (product: Product, quantity = 1, options?: { cartKey?: string; variantId?: string; variantLabel?: string }) =>
    // Unpriced products are listed but never orderable (server also rejects them). A product sold in colors
    // is only added as one color (from its product page).
    !hasApprovedPrice(product) || !(Number(product.stockCount) > 0) || (product.hasVariants && !options?.variantId)
      ? undefined
      : dispatch({ type: 'ADD_ITEM', product, quantity, ...options });

  const removeItem = (productId: string, cartKey?: string) =>
    dispatch({ type: 'REMOVE_ITEM', productId, cartKey });

  const updateQuantity = (productId: string, quantity: number, cartKey?: string) =>
    dispatch({ type: 'UPDATE_QUANTITY', productId, quantity, cartKey });

  const clearCart = () => dispatch({ type: 'CLEAR_CART' });

  return (
    <CartContext.Provider
      value={{ items, itemCount, total, hydrated, addItem, removeItem, updateQuantity, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
