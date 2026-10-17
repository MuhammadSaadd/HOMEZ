import fs from "node:fs/promises";
import { CSV_COLUMNS, NormalizedProduct, OUTPUT_CSV } from "./config";

function csvValue(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export async function exportProducts(products: NormalizedProduct[]) {
  await exportProductsToFile(OUTPUT_CSV, products);
}

export async function exportProductsToFile(filePath: string, products: NormalizedProduct[]) {
  const rows = [
    CSV_COLUMNS.join(","),
    ...products.map((product) => CSV_COLUMNS.map((column) => csvValue(product[column])).join(",")),
  ];
  await fs.writeFile(filePath, `${rows.join("\n")}\n`);
}

export async function exportRowsToFile(filePath: string, columns: string[], rows: Record<string, unknown>[]) {
  const lines = [columns.join(","), ...rows.map((row) => columns.map((column) => csvValue(row[column])).join(","))];
  await fs.writeFile(filePath, `${lines.join("\n")}\n`);
}
