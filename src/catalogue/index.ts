export type { BatchJobRow, Product } from "@/domain/product";
export type { ProductSource } from "./source";
export { LocalJsonProductSource } from "./local";
export type {
  BatchImportResult,
  CatalogFormat,
  ImportIssue,
  ImportResult,
} from "./import";
export {
  decodeCatalogueBytes,
  exportCatalogue,
  htmlToText,
  parseBatchJobs,
  parseCatalogue,
} from "./import";
export type { IndexedProduct, SearchField } from "./search";
export { indexProduct, searchIndexed, searchProducts } from "./search";
export { DEMO_PRODUCTS } from "./demo-data";
