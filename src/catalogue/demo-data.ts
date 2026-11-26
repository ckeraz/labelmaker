import type { Product } from "@/domain/product";

/**
 * Permanent catalogue master data for demos and tests. Every value is a string
 * and there is deliberately no `quantity` field — quantity is transactional
 * label data, never part of a product record.
 */
export const DEMO_PRODUCTS: Product[] = [
  { sku: "BRK-100-BLK", description: "Angle Bracket, Black", option1: "Black", option2: "100 mm", option3: "Left Hand", category: "Brackets", material: "Powder-Coated Steel", binLocation: "A-01" },
  { sku: "BRK-100-ZNC", description: "Angle Bracket, Zinc Plated", option1: "Zinc Plated", option2: "100 mm", category: "Brackets", material: "Steel", binLocation: "A-02" },
  { sku: "BRK-150-SS", description: "Angle Bracket, Stainless", option1: "Stainless Steel", option2: "150 mm", category: "Brackets", material: "Stainless Steel 304", binLocation: "A-03" },
  { sku: "BRK-200-GAL", description: "Angle Bracket, Galvanised", option1: "Galvanised", option2: "200 mm", category: "Brackets", material: "Galvanised Steel", binLocation: "A-04" },
  { sku: "HND-160-ALU", description: "Drawer Handle, Aluminium", option1: "Aluminium", option2: "160 mm", category: "Handles", material: "Anodised Aluminium", family: "Pull Handles", binLocation: "B-01" },
  { sku: "HND-200-BLK", description: "Cabinet Handle, Black", option1: "Black", option2: "200 mm", category: "Handles", material: "Zinc Alloy", family: "Pull Handles", binLocation: "B-02" },
  { sku: "HND-250-SS", description: "Cabinet Handle, Stainless", option1: "Stainless Steel", option2: "250 mm", category: "Handles", material: "Stainless Steel 316", family: "Pull Handles", binLocation: "B-03" },
  { sku: "PLT-050-STE", description: "Mounting Plate, 50 mm", option1: "Steel", option2: "50 x 50 mm", category: "Plates", material: "Mild Steel", binLocation: "C-01" },
  { sku: "PLT-100-ALU", description: "Mounting Plate, 100 mm", option1: "Aluminium", option2: "100 x 100 mm", category: "Plates", material: "Aluminium 5052", binLocation: "C-02" },
  { sku: "PLT-150-SS", description: "Mounting Plate, 150 mm", option1: "Stainless Steel", option2: "150 x 150 mm", category: "Plates", material: "Stainless Steel 304", binLocation: "C-03" },
  { sku: "HNG-100-SS", description: "Butt Hinge, 100 mm", option1: "Stainless Steel", option2: "100 mm", option3: "Plain Bearing", category: "Hinges", material: "Stainless Steel 304", binLocation: "D-01" },
  { sku: "HNG-150-GAL", description: "Butt Hinge, 150 mm", option1: "Galvanised", option2: "150 mm", option3: "Plain Bearing", category: "Hinges", material: "Galvanised Steel", binLocation: "D-02" },
  { sku: "HNG-200-SS", description: "Piano Hinge, 200 mm", option1: "Stainless Steel", option2: "200 mm", option3: "Continuous", category: "Hinges", material: "Stainless Steel 316", binLocation: "D-03" },
  { sku: "CST-075-RBR", description: "Swivel Caster, 75 mm", option1: "Rubber", option2: "75 mm", option3: "Swivel", category: "Casters", material: "Steel / Rubber", binLocation: "E-01" },
  { sku: "CST-100-PU", description: "Swivel Caster, 100 mm", option1: "Polyurethane", option2: "100 mm", option3: "Swivel + Brake", category: "Casters", material: "Steel / PU", binLocation: "E-02" },
  { sku: "CST-125-IRN", description: "Fixed Caster, 125 mm", option1: "Cast Iron", option2: "125 mm", option3: "Fixed", category: "Casters", material: "Cast Iron", binLocation: "E-03" },
  { sku: "FST-M06-HX", description: "Hex Bolt, M6 x 30", option1: "Zinc Plated", option2: "M6", option3: "30 mm", category: "Fasteners", material: "Steel 8.8", family: "Hex Bolts", barcode: "FST-M06-30" },
  { sku: "FST-M08-HX", description: "Hex Bolt, M8 x 40", option1: "Zinc Plated", option2: "M8", option3: "40 mm", category: "Fasteners", material: "Steel 8.8", family: "Hex Bolts", barcode: "FST-M08-40" },
  { sku: "FST-M10-HX", description: "Hex Bolt, M10 x 50", option1: "Stainless", option2: "M10", option3: "50 mm", category: "Fasteners", material: "Stainless A2", family: "Hex Bolts", barcode: "FST-M10-50" },
  { sku: "NUT-M06-HX", description: "Hex Nut, M6", option1: "Zinc Plated", option2: "M6", category: "Fasteners", material: "Steel 8", family: "Hex Nuts", barcode: "NUT-M06" },
  { sku: "NUT-M08-HX", description: "Hex Nut, M8", option1: "Zinc Plated", option2: "M8", category: "Fasteners", material: "Steel 8", family: "Hex Nuts", barcode: "NUT-M08" },
  { sku: "WSH-M06-FLT", description: "Flat Washer, M6", option1: "Zinc Plated", option2: "M6", category: "Fasteners", material: "Steel", family: "Washers", barcode: "WSH-M06" },
  { sku: "WSH-M08-FLT", description: "Flat Washer, M8", option1: "Zinc Plated", option2: "M8", category: "Fasteners", material: "Steel", family: "Washers", barcode: "WSH-M08" },
  { sku: "CBL-010-CLR", description: "Cable Clip, 10 mm, Clear", option1: "Clear", option2: "10 mm", category: "Cable Clips", material: "Nylon 66", family: "Cable Clips", binLocation: "F-01" },
  { sku: "CBL-014-BLK", description: "Cable Clip, 14 mm, Black", option1: "Black", option2: "14 mm", category: "Cable Clips", material: "Nylon 66", family: "Cable Clips", binLocation: "F-02" },
  { sku: "CBL-020-WHT", description: "Cable Clip, 20 mm, White", option1: "White", option2: "20 mm", category: "Cable Clips", material: "Nylon 66", family: "Cable Clips", binLocation: "F-03" },
  { sku: "GSK-050-NBR", description: "Gasket Ring, 50 mm", option1: "NBR Rubber", option2: "50 mm", category: "Seals", material: "Nitrile Rubber", binLocation: "G-01" },
  { sku: "GSK-075-SIL", description: "Gasket Ring, 75 mm", option1: "Silicone", option2: "75 mm", category: "Seals", material: "Silicone", binLocation: "G-02" },
];
