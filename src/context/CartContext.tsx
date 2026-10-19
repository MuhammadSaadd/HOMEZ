'use client';

import React, { createContext, useContext, useReducer, useEffect, useRef, useState } from 'react';
import { CartItem, CartAction, Product } from '@/types';
import { sanitizeProductForPublic } from '@/lib/productSanitize';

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
      if (existing) {
        return state.map((i) =>
          getCartKey(i) === nextCartKey
            ? { ...i, quantity: i.quantity + qty }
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

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const total = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const addItem = (product: Product, quantity = 1, options?: { cartKey?: string; variantId?: string; variantLabel?: string }) =>
    // Unpriced products are listed but never orderable (server also rejects them).
    !(Number(product.price) > 0) || product.needsPrice === true ? undefined : dispatch({ type: 'ADD_ITEM', product, quantity, ...options });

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
