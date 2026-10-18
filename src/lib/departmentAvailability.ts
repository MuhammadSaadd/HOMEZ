'use client';

import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Product } from '@/types';
import { normalizeProduct } from '@/lib/storefrontNormalize';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { getCatalogIndexRaw } from '@/lib/catalogIndexClient';
import {
  summarizeDepartments,
  type DepartmentAvailability,
  type DepartmentChild,
} from '@/lib/departmentSummary';

export type { DepartmentAvailability, DepartmentChild, DepartmentStats } from '@/lib/departmentSummary';

/**
 * Which departments actually have approved, public products right now.
 *
 * The department list itself (`RETAIL_DEPARTMENTS`) is the stable structure; this module decides
 * what to *show* from live catalogue data, so navigation never advertises empty departments and a
 * new spreadsheet import makes its departments and child shelves appear with no code change.
 *
 * The store layout computes the summary on the server (from the cached catalogue index) and passes it
 * through `DepartmentAvailabilityProvider`, so header, footer and department strip are correct in the
 * first HTML. The client only fetches when the server could not read the catalogue, or when the cached
 * summary is older than `TTL_MS`.
 *
 * - `ready`: counts are real; hide departments whose count is 0.
 * - `unavailable`: the catalogue request failed. Counts are unknown, so callers keep plain links and
 *   must not print sub-lines or counts.
 */
const STORAGE_KEY = 'homex_department_availability_v1';
const TTL_MS = 5 * 60 * 1000;

let memo: { at: number; value: DepartmentAvailability } | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<(value: DepartmentAvailability) => void>();

const ServerAvailabilityContext = createContext<DepartmentAvailability | null>(null);

export function DepartmentAvailabilityProvider({ initial, children }: { initial: DepartmentAvailability; children: ReactNode }) {
  return createElement(ServerAvailabilityContext.Provider, { value: initial }, children);
}

function publish(value: DepartmentAvailability) {
  if (value.status === 'ready') {
    memo = { at: Date.now(), value };
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(memo));
    } catch {
      /* storage unavailable: in-memory cache only */
    }
  } else {
    memo = null;
  }
  listeners.forEach((fn) => fn(value));
}

/** Lets pages that already loaded the catalogue share it, so navigation needs no second request. */
export function seedDepartmentAvailability(products: Product[]) {
  publish({ status: 'ready', bySlug: summarizeDepartments(products) });
}

function readFresh(): DepartmentAvailability | null {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; value?: DepartmentAvailability };
    if (parsed?.value?.status === 'ready' && typeof parsed.at === 'number' && Date.now() - parsed.at < TTL_MS) {
      memo = { at: parsed.at, value: parsed.value };
      return parsed.value;
    }
  } catch {
    /* ignore corrupt cache */
  }
  return null;
}

async function fetchAvailability(): Promise<void> {
  try {
    const items = await getCatalogIndexRaw();
    seedDepartmentAvailability(items.map((row) => sanitizeProductForPublic(normalizeProduct(row))));
  } catch {
    publish({ status: 'unavailable' });
  }
}

function ensureLoaded(force = false) {
  if (!force) {
    const fresh = readFresh();
    if (fresh) {
      listeners.forEach((fn) => fn(fresh));
      return;
    }
  }
  if (!inflight) {
    inflight = fetchAvailability().finally(() => {
      inflight = null;
    });
  }
}

export function useDepartmentAvailability(): { availability: DepartmentAvailability; retry: () => void } {
  const serverValue = useContext(ServerAvailabilityContext);
  const [availability, setAvailability] = useState<DepartmentAvailability>(serverValue ?? { status: 'loading' });

  useEffect(() => {
    if (serverValue?.status === 'ready' && !memo) {
      // Adopt the server summary as the client cache so other components and later pages reuse it.
      memo = { at: Date.now(), value: serverValue };
    }
    listeners.add(setAvailability);
    ensureLoaded();
    return () => {
      listeners.delete(setAvailability);
    };
  }, [serverValue]);

  return {
    availability,
    retry: () => {
      setAvailability({ status: 'loading' });
      ensureLoaded(true);
    },
  };
}

/**
 * Departments to list in navigation.
 * ready → only those with products; unavailable → all (plain links); loading → [] (callers show a skeleton).
 */
export function visibleDepartments<T extends { slug: string }>(departments: readonly T[], availability: DepartmentAvailability): T[] {
  if (availability.status === 'ready') return departments.filter((d) => (availability.bySlug[d.slug]?.count ?? 0) > 0);
  if (availability.status === 'unavailable') return [...departments];
  return [];
}

export function departmentChildren(availability: DepartmentAvailability, slug: string): DepartmentChild[] {
  return availability.status === 'ready' ? availability.bySlug[slug]?.children ?? [] : [];
}
