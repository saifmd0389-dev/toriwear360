import sharp, { type Metadata } from 'sharp';

export const MAX_CUSTOM_PNG_BYTES = 15 * 1024 * 1024; // 15 MB raw PNG limit
export const MAX_CUSTOM_PNG_DIMENSION = 6000;
export const MIN_CUSTOM_PNG_DIMENSION = 64;

export interface CustomPrintTierConfig {
  productId: string;
  name: string;
  fitStyle: string;
  gsm?: number;
  gsmLabel: string;
  unitPrice: number;
  department: 'MEN' | 'KIDS';
  world: string;
  category: string;
  skuPrefix: string;
  allowedSizes: string[];
  description: string;
  enabled?: boolean;
}

export interface CustomPrintColorConfig {
  name: string;
  hex: string;
  teeFill?: string;
  teeStroke?: string;
  enabled?: boolean;
}

export interface CustomPrintSizeConfig {
  id: string;
  name: string;
  dimensions: string;
  price: number;
  previewScale: number;
  enabled?: boolean;
}

export type CustomDesignSubmissionStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'FEATURED'
  | 'HIDDEN';

export interface CustomDesignGalleryRecord {
  id: string;
  orderId?: string;
  orderNumber?: string;
  designUrl: string;
  filename?: string;
  title: string;
  customerDisplayName: string;
  customerEmail?: string;
  fitStyle?: string;
  color?: string;
  placement?: string;
  printSize?: string;
  size?: string;
  notes?: string;
  status: CustomDesignSubmissionStatus;
  curatedByAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomPrintStudioConfig {
  tiers: CustomPrintTierConfig[];
  colors: CustomPrintColorConfig[];
  placements: string[];
  printSizes: CustomPrintSizeConfig[];
  showcaseEnabled: boolean;
  gallerySubmissions: CustomDesignGalleryRecord[];
}

export const CUSTOM_PRINT_TIERS: Record<string, CustomPrintTierConfig> = {
  'custom-tee-oversized-240': {
    productId: 'custom-tee-oversized-240',
    name: 'Custom Print · 240 GSM Oversized Tee',
    fitStyle: 'Oversized 240 GSM',
    gsm: 240,
    gsmLabel: '240 GSM French Terry',
    unitPrice: 1499,
    department: 'MEN',
    world: 'custom',
    category: 'Custom Prints',
    skuPrefix: 'TORI-CUST-OV240',
    allowedSizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    description: 'Heavyweight 240 GSM dropped-shoulder blank custom printed with your uploaded PNG artwork.',
    enabled: true,
  },
  'custom-tee-regular-200': {
    productId: 'custom-tee-regular-200',
    name: 'Custom Print · 200 GSM Classic Crew Tee',
    fitStyle: 'Classic Crew 200 GSM',
    gsm: 200,
    gsmLabel: '200 GSM Combed Cotton',
    unitPrice: 1299,
    department: 'MEN',
    world: 'custom',
    category: 'Custom Prints',
    skuPrefix: 'TORI-CUST-RG200',
    allowedSizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    description: 'Structured 200 GSM regular-fit combed cotton tee printed with your custom PNG graphic.',
    enabled: true,
  },
  'custom-tee-kids-180': {
    productId: 'custom-tee-kids-180',
    name: 'Custom Print · 180 GSM Kids Soft Tee',
    fitStyle: 'Kids Soft 180 GSM',
    gsm: 180,
    gsmLabel: '180 GSM Bio-Washed',
    unitPrice: 999,
    department: 'KIDS',
    world: 'custom',
    category: 'Custom Prints',
    skuPrefix: 'TORI-CUST-KD180',
    allowedSizes: ['4Y', '6Y', '8Y', '10Y', '12Y', '14Y'],
    description: 'Ultra-soft bio-washed 180 GSM kids tee custom printed with your uploaded PNG design.',
    enabled: true,
  },
};

export const CUSTOM_PRINT_PLACEMENTS = [
  'Front Oversized',
  'Left Chest',
  'Back Oversized',
  'Center Chest',
] as const;

export const CUSTOM_PRINT_COLORS: ReadonlyArray<CustomPrintColorConfig> = [
  { name: 'Void Black', hex: '#111115', teeFill: '#18181f', teeStroke: '#30313d', enabled: true },
  { name: 'Chalk White', hex: '#F5F4F0', teeFill: '#f1f0eb', teeStroke: '#d4d4d8', enabled: true },
  { name: 'Ash Slate', hex: '#3B3D47', teeFill: '#3b3d47', teeStroke: '#525563', enabled: true },
  { name: 'Crimson Oxide', hex: '#6E1418', teeFill: '#66161a', teeStroke: '#8d2429', enabled: true },
];

export const DEFAULT_CUSTOM_PRINT_SIZES: ReadonlyArray<CustomPrintSizeConfig> = [
  { id: 'a4', name: 'A4', dimensions: '8.3 × 11.7 in', price: 200, previewScale: 0.65, enabled: true },
  { id: 'a3', name: 'A3', dimensions: '11.7 × 16.5 in', price: 400, previewScale: 0.85, enabled: true },
  { id: 'a2', name: 'A2', dimensions: '16.5 × 23.4 in', price: 500, previewScale: 1.0, enabled: true },
];

export const DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG: CustomPrintStudioConfig = {
  tiers: Object.values(CUSTOM_PRINT_TIERS).map((t) => ({ ...t, allowedSizes: [...t.allowedSizes] })),
  colors: CUSTOM_PRINT_COLORS.map((c) => ({ ...c })),
  placements: [...CUSTOM_PRINT_PLACEMENTS],
  printSizes: DEFAULT_CUSTOM_PRINT_SIZES.map((s) => ({ ...s })),
  showcaseEnabled: true,
  gallerySubmissions: [],
};

export function sanitizeHexColor(raw: unknown, fallback = '#111115'): string {
  const clean = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function adjustHexShade(hex: string, delta: number): string {
  const clean = sanitizeHexColor(hex, '#111115').slice(1);
  const r = Math.max(0, Math.min(255, parseInt(clean.slice(0, 2), 16) + delta));
  const g = Math.max(0, Math.min(255, parseInt(clean.slice(2, 4), 16) + delta));
  const b = Math.max(0, Math.min(255, parseInt(clean.slice(4, 6), 16) + delta));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
}

export function normalizeCustomPrintStudioConfig(raw?: Partial<CustomPrintStudioConfig> | null): CustomPrintStudioConfig {
  const rawTiers = Array.isArray(raw?.tiers) && raw!.tiers.length > 0 ? raw!.tiers : DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.tiers;
  const seenTierIds = new Set<string>();
  const tiers: CustomPrintTierConfig[] = [];

  for (let i = 0; i < rawTiers.length; i++) {
    const t = rawTiers[i] as any;
    const rawId = String(t?.productId || `custom-tee-tier-${i + 1}`)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '');
    const productId = rawId.startsWith('custom-tee-') ? rawId : `custom-tee-${rawId || `tier-${i + 1}`}`;
    if (!productId || seenTierIds.has(productId)) continue;
    seenTierIds.add(productId);

    const baseline = CUSTOM_PRINT_TIERS[productId];
    const parsedSizes = Array.isArray(t?.allowedSizes)
      ? t.allowedSizes.map((s: any) => String(s || '').trim()).filter(Boolean)
      : baseline?.allowedSizes || ['S', 'M', 'L', 'XL'];
    const parsedGsm = Math.max(120, Math.min(450, Math.round(Number(t?.gsm || baseline?.gsm || 220))));
    const rawPriceNum =
      t?.unitPrice !== undefined && t?.unitPrice !== null && String(t.unitPrice).trim() !== ''
        ? Number(t.unitPrice)
        : (baseline?.unitPrice ?? 1299);
    const parsedPrice = Number.isFinite(rawPriceNum)
      ? Math.max(0, Math.min(999999, Math.round(rawPriceNum)))
      : (baseline?.unitPrice ?? 1299);
    const dept: 'MEN' | 'KIDS' = String(t?.department || baseline?.department || 'MEN').toUpperCase() === 'KIDS' ? 'KIDS' : 'MEN';

    tiers.push({
      productId,
      name: String(t?.name || baseline?.name || `Custom Print · ${parsedGsm} GSM Tee`).trim().slice(0, 120),
      fitStyle: String(t?.fitStyle || baseline?.fitStyle || `${parsedGsm} GSM Fit`).trim().slice(0, 80),
      gsm: parsedGsm,
      gsmLabel: String(t?.gsmLabel || baseline?.gsmLabel || `${parsedGsm} GSM Cotton`).trim().slice(0, 80),
      unitPrice: parsedPrice,
      department: dept,
      world: 'custom',
      category: 'Custom Prints',
      skuPrefix: String(t?.skuPrefix || baseline?.skuPrefix || `TORI-CUST-${i + 1}`).trim().toUpperCase().slice(0, 24),
      allowedSizes: parsedSizes.length > 0 ? Array.from(new Set(parsedSizes)) : ['M', 'L', 'XL'],
      description: String(t?.description || baseline?.description || 'Custom printed blank tee with your PNG artwork.').trim().slice(0, 300),
      enabled: t?.enabled !== false,
    });
  }

  const rawColors = Array.isArray(raw?.colors) && raw!.colors.length > 0 ? raw!.colors : DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.colors;
  const seenColorNames = new Set<string>();
  const colors: CustomPrintColorConfig[] = [];
  for (const c of rawColors as any[]) {
    const name = String(c?.name || '').trim().slice(0, 48);
    if (!name || seenColorNames.has(name.toLowerCase())) continue;
    seenColorNames.add(name.toLowerCase());
    const hex = sanitizeHexColor(c?.hex, '#111115');
    const isLight = parseInt(hex.slice(1, 3), 16) * 0.299 + parseInt(hex.slice(3, 5), 16) * 0.587 + parseInt(hex.slice(5, 7), 16) * 0.114 > 175;
    colors.push({
      name,
      hex,
      teeFill: sanitizeHexColor(c?.teeFill, hex),
      teeStroke: sanitizeHexColor(c?.teeStroke, adjustHexShade(hex, isLight ? -28 : 26)),
      enabled: c?.enabled !== false,
    });
  }

  const rawPlacements = Array.isArray(raw?.placements) && raw!.placements.length > 0
    ? raw!.placements
    : [...CUSTOM_PRINT_PLACEMENTS];
  const placements = Array.from(
    new Set(
      rawPlacements
        .map((p: any) => String(p || '').trim().slice(0, 48))
        .filter(Boolean)
    )
  );

  const rawPrintSizes = Array.isArray(raw?.printSizes) && raw!.printSizes.length > 0
    ? raw!.printSizes
    : DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.printSizes;
  const seenPrintSizeKeys = new Set<string>();
  const printSizes: CustomPrintSizeConfig[] = [];
  for (let i = 0; i < rawPrintSizes.length; i++) {
    const s = rawPrintSizes[i] as any;
    const name = String(s?.name || '').trim().slice(0, 48);
    if (!name || seenPrintSizeKeys.has(name.toLowerCase())) continue;
    seenPrintSizeKeys.add(name.toLowerCase());
    const id = String(s?.id || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '') || `size-${i + 1}`;
    const rawPriceNum =
      s?.price !== undefined && s?.price !== null && String(s.price).trim() !== ''
        ? Number(s.price)
        : 0;
    const parsedSizePrice = Number.isFinite(rawPriceNum)
      ? Math.max(0, Math.min(999999, Math.round(rawPriceNum)))
      : 0;
    const rawScale = Number(s?.previewScale);
    const previewScale = Number.isFinite(rawScale)
      ? Math.max(0.35, Math.min(1.15, Number(rawScale.toFixed(2))))
      : 0.85;
    printSizes.push({
      id,
      name,
      dimensions: String(s?.dimensions || '').trim().slice(0, 48),
      price: parsedSizePrice,
      previewScale,
      enabled: s?.enabled !== false,
    });
  }

  const validStatuses = new Set<CustomDesignSubmissionStatus>(['PENDING_REVIEW', 'APPROVED', 'FEATURED', 'HIDDEN']);
  const rawGallery = Array.isArray(raw?.gallerySubmissions) ? raw!.gallerySubmissions : [];
  const seenGalleryIds = new Set<string>();
  const gallerySubmissions: CustomDesignGalleryRecord[] = [];
  for (const g of rawGallery as any[]) {
    const id = String(g?.id || '').trim();
    const designUrl = String(g?.designUrl || '').trim();
    if (!id || seenGalleryIds.has(id) || !isValidCustomDesignUrl(designUrl)) continue;
    seenGalleryIds.add(id);
    const statusRaw = String(g?.status || 'PENDING_REVIEW').toUpperCase() as CustomDesignSubmissionStatus;
    gallerySubmissions.push({
      id,
      orderId: g?.orderId ? String(g.orderId) : undefined,
      orderNumber: g?.orderNumber ? String(g.orderNumber) : undefined,
      designUrl,
      filename: g?.filename ? String(g.filename).slice(0, 120) : undefined,
      title: String(g?.title || g?.filename || 'Custom Print Submission').trim().slice(0, 120),
      customerDisplayName: String(g?.customerDisplayName || 'TORI Creator').trim().slice(0, 80),
      customerEmail: g?.customerEmail ? String(g.customerEmail).trim().slice(0, 120) : undefined,
      fitStyle: g?.fitStyle ? String(g.fitStyle).trim().slice(0, 80) : undefined,
      color: g?.color ? String(g.color).trim().slice(0, 48) : undefined,
      placement: g?.placement ? String(g.placement).trim().slice(0, 48) : undefined,
      printSize: g?.printSize ? String(g.printSize).trim().slice(0, 64) : undefined,
      size: g?.size ? String(g.size).trim().slice(0, 20) : undefined,
      notes: g?.notes ? String(g.notes).trim().slice(0, 500) : undefined,
      status: validStatuses.has(statusRaw) ? statusRaw : 'PENDING_REVIEW',
      curatedByAdmin: Boolean(g?.curatedByAdmin),
      createdAt: String(g?.createdAt || new Date().toISOString()),
      updatedAt: String(g?.updatedAt || new Date().toISOString()),
    });
  }

  return {
    tiers: tiers.length > 0 ? tiers : DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.tiers.map((t) => ({ ...t })),
    colors: colors.length > 0 ? colors : DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.colors.map((c) => ({ ...c })),
    placements: placements.length > 0 ? placements : [...CUSTOM_PRINT_PLACEMENTS],
    printSizes: printSizes.length > 0 ? printSizes : DEFAULT_CUSTOM_PRINT_SIZES.map((s) => ({ ...s })),
    showcaseEnabled: raw?.showcaseEnabled !== undefined ? Boolean(raw.showcaseEnabled) : true,
    gallerySubmissions,
  };
}

export function isCustomPrintProductId(productId?: string | null, studioConfig?: CustomPrintStudioConfig | null): boolean {
  if (!productId) return false;
  const clean = productId.trim();
  if (Object.prototype.hasOwnProperty.call(CUSTOM_PRINT_TIERS, clean)) return true;
  if (clean.startsWith('custom-tee-')) return true;
  if (studioConfig?.tiers?.some((t) => t.productId === clean)) return true;
  return false;
}

export function getCustomPrintTier(productId: string, studioConfig?: CustomPrintStudioConfig | null): CustomPrintTierConfig | null {
  const key = String(productId || '').trim();
  if (studioConfig?.tiers) {
    const match = studioConfig.tiers.find((t) => t.productId === key);
    if (match) return match;
  }
  return CUSTOM_PRINT_TIERS[key] || null;
}

export function normalizeCustomPlacement(raw?: string | null, studioConfig?: CustomPrintStudioConfig | null): string {
  const cleaned = String(raw || '').trim();
  const pool = studioConfig?.placements && studioConfig.placements.length > 0
    ? studioConfig.placements
    : [...CUSTOM_PRINT_PLACEMENTS];
  const match = pool.find((p) => p.toLowerCase() === cleaned.toLowerCase());
  return match || pool[0] || 'Front Oversized';
}

export function normalizeCustomColor(raw?: string | null, studioConfig?: CustomPrintStudioConfig | null): string {
  const cleaned = String(raw || '').trim();
  const pool = studioConfig?.colors && studioConfig.colors.length > 0
    ? studioConfig.colors.filter((c) => c.enabled !== false)
    : CUSTOM_PRINT_COLORS;
  const activePool = pool.length > 0 ? pool : CUSTOM_PRINT_COLORS;
  const match = activePool.find((c) => c.name.toLowerCase() === cleaned.toLowerCase());
  return match ? match.name : activePool[0].name;
}

export function resolveCustomPrintSize(
  raw?: string | null,
  studioConfig?: CustomPrintStudioConfig | null
): CustomPrintSizeConfig | null {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return null;
  const pool = studioConfig?.printSizes && studioConfig.printSizes.length > 0
    ? studioConfig.printSizes.filter((s) => s.enabled !== false)
    : [...DEFAULT_CUSTOM_PRINT_SIZES];
  const activePool = pool.length > 0 ? pool : [...DEFAULT_CUSTOM_PRINT_SIZES];
  const lower = cleaned.toLowerCase();
  const match = activePool.find(
    (s) =>
      s.id.toLowerCase() === lower ||
      s.name.toLowerCase() === lower ||
      lower.startsWith(`${s.name.toLowerCase()} (`)
  );
  return match || activePool[0] || null;
}

export function buildMergedCustomDesignSubmissions(
  studioConfig: CustomPrintStudioConfig,
  orders: Array<{
    id: string;
    orderNumber?: string;
    customerName?: string;
    customerEmail?: string;
    createdAt?: Date | string;
    items?: Array<{
      id?: string;
      productId?: string;
      productName?: string;
      size?: string;
      color?: string;
      isCustomDesign?: boolean;
      customDesignUrl?: string;
      customDesignFilename?: string;
      customPlacement?: string;
      customPrintSize?: string;
      customFitStyle?: string;
      customNotes?: string;
    }>;
  }>
): CustomDesignGalleryRecord[] {
  const moderatedById = new Map<string, CustomDesignGalleryRecord>();
  for (const g of studioConfig.gallerySubmissions || []) {
    moderatedById.set(g.id, g);
  }

  const mergedMap = new Map<string, CustomDesignGalleryRecord>();

  for (const ord of orders || []) {
    const ordCreatedIso = ord.createdAt ? new Date(ord.createdAt).toISOString() : new Date().toISOString();
    (ord.items || []).forEach((it, idx) => {
      const hasUrl = it?.customDesignUrl && isValidCustomDesignUrl(it.customDesignUrl);
      if (!it?.isCustomDesign && !hasUrl) return;
      if (!hasUrl) return;

      const subId = `ordsub_${ord.id}_${it.id || idx + 1}`;
      const existingMod = moderatedById.get(subId);
      const rawCustomerName = String(ord.customerName || 'Customer').trim();
      const displayFallback = rawCustomerName.split(/\s+/)[0] || 'Creator';

      mergedMap.set(subId, {
        id: subId,
        orderId: ord.id,
        orderNumber: ord.orderNumber || ord.id,
        designUrl: it.customDesignUrl!,
        filename: it.customDesignFilename || existingMod?.filename || 'custom-design.png',
        title: existingMod?.title || it.customDesignFilename?.replace(/\.png$/i, '').replace(/[_-]+/g, ' ') || it.productName || 'Custom PNG Print',
        customerDisplayName: existingMod?.customerDisplayName || displayFallback,
        customerEmail: existingMod?.customerEmail || ord.customerEmail,
        fitStyle: existingMod?.fitStyle || it.customFitStyle || it.productName,
        color: existingMod?.color || it.color,
        placement: existingMod?.placement || it.customPlacement,
        printSize: existingMod?.printSize || it.customPrintSize,
        size: existingMod?.size || it.size,
        notes: existingMod?.notes || it.customNotes,
        status: existingMod?.status || 'PENDING_REVIEW',
        curatedByAdmin: Boolean(existingMod?.curatedByAdmin),
        createdAt: existingMod?.createdAt || ordCreatedIso,
        updatedAt: existingMod?.updatedAt || ordCreatedIso,
      });
    });
  }

  // Include standalone curated gallery entries created directly in Admin
  for (const g of studioConfig.gallerySubmissions || []) {
    if (!mergedMap.has(g.id)) {
      mergedMap.set(g.id, g);
    }
  }

  return Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function buildCustomPrintVariantId(tier: CustomPrintTierConfig, color: string, size: string): string {
  const cleanColor = color.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'BLK';
  const cleanSize = size.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'M';
  return `${tier.productId}-${cleanColor}-${cleanSize}`;
}

export function buildCustomPrintSku(tier: CustomPrintTierConfig, color: string, size: string): string {
  const cleanColor = color.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'BLK';
  const cleanSize = size.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'M';
  return `${tier.skuPrefix}-${cleanColor}-${cleanSize}`;
}

export function sanitizeCustomPngFilename(raw?: string | null): string {
  const base = String(raw || 'custom-design.png')
    .replace(/^.*[\\/]/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+|_+$/g, '');
  const withoutExt = base.replace(/\.[a-zA-Z0-9]+$/, '').replace(/^_+|_+$/g, '') || 'custom-design';
  return `${withoutExt.slice(0, 64)}.png`;
}

export function isValidCustomDesignUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/generated-assets/custom-designs/')) return true;
  if (/^https?:\/\/.+\.(png)(\?.*)?$/i.test(trimmed)) return true;
  return false;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export class CustomPngValidationError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'CustomPngValidationError';
    this.statusCode = statusCode;
  }
}

export interface ValidatedCustomPngResult {
  buffer: Buffer;
  filename: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  sizeBytes: number;
}

export async function validateAndPrepareCustomPngUpload(
  dataUrl: string,
  rawFilename?: string
): Promise<ValidatedCustomPngResult> {
  const raw = String(dataUrl || '').trim();
  if (!raw) {
    throw new CustomPngValidationError('Please upload a PNG file.');
  }

  const match = raw.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (!match) {
    throw new CustomPngValidationError('Invalid image payload. Only base64 PNG uploads are accepted.');
  }

  const declaredMime = match[1].trim().toLowerCase();
  if (declaredMime !== 'image/png' && declaredMime !== 'image/x-png') {
    throw new CustomPngValidationError('Only PNG (.png) files are supported for custom apparel printing.');
  }

  if (rawFilename && /\.[a-z0-9]+$/i.test(rawFilename) && !/\.png$/i.test(rawFilename.trim())) {
    throw new CustomPngValidationError('Only PNG (.png) files are supported for custom apparel printing.');
  }

  const base64Body = match[2].replace(/\s+/g, '');
  const rawBuffer = Buffer.from(base64Body, 'base64');

  if (!rawBuffer || rawBuffer.length < 32) {
    throw new CustomPngValidationError('Uploaded PNG file is empty or corrupted.');
  }

  if (rawBuffer.length > MAX_CUSTOM_PNG_BYTES) {
    throw new CustomPngValidationError('PNG file size must be 15 MB or smaller.');
  }

  if (!rawBuffer.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new CustomPngValidationError('File content is not a valid PNG signature. Please export as a true .png file.');
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(rawBuffer, { limitInputPixels: 64_000_000 }).metadata();
  } catch {
    throw new CustomPngValidationError('Unable to decode PNG image. Please verify the file is not corrupted.');
  }

  if (metadata.format !== 'png') {
    throw new CustomPngValidationError('Only genuine PNG (.png) images are permitted.');
  }

  const width = Number(metadata.width || 0);
  const height = Number(metadata.height || 0);
  if (width < MIN_CUSTOM_PNG_DIMENSION || height < MIN_CUSTOM_PNG_DIMENSION) {
    throw new CustomPngValidationError(`PNG artwork must be at least ${MIN_CUSTOM_PNG_DIMENSION}×${MIN_CUSTOM_PNG_DIMENSION} px for crisp printing.`);
  }
  if (width > MAX_CUSTOM_PNG_DIMENSION || height > MAX_CUSTOM_PNG_DIMENSION) {
    throw new CustomPngValidationError(`PNG dimensions must not exceed ${MAX_CUSTOM_PNG_DIMENSION}×${MAX_CUSTOM_PNG_DIMENSION} px.`);
  }

  // Re-encode strictly as lossless PNG preserving full RGBA alpha transparency while stripping non-image chunks
  const cleanPngBuffer = await sharp(rawBuffer, { limitInputPixels: 64_000_000 })
    .rotate()
    .png({ compressionLevel: 6, adaptiveFiltering: true })
    .toBuffer();

  return {
    buffer: cleanPngBuffer,
    filename: sanitizeCustomPngFilename(rawFilename),
    width,
    height,
    hasAlpha: Boolean(metadata.hasAlpha),
    sizeBytes: cleanPngBuffer.length,
  };
}
