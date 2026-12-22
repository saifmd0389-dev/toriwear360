import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileImage,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Star,
  Upload,
  X,
} from 'lucide-react';
import { Product } from '../types';
import { apiClient } from '../services/apiClient';

export interface CustomPrintTierOption {
  productId: string;
  name: string;
  fitStyle: string;
  gsm: number;
  gsmLabel: string;
  unitPrice: number;
  department: 'MEN' | 'KIDS';
  sizes: string[];
  description: string;
}

export interface CustomPrintColorOption {
  name: string;
  hex: string;
  teeFill: string;
  teeStroke: string;
}

export interface CustomPrintSizeOption {
  id: string;
  name: string;
  dimensions: string;
  price: number;
  previewScale: number;
}

export interface ApprovedGalleryItem {
  id: string;
  title: string;
  designUrl: string;
  customerDisplayName: string;
  fitStyle?: string;
  color?: string;
  placement?: string;
  printSize?: string;
  status: 'APPROVED' | 'FEATURED';
  createdAt: string;
}

const DEFAULT_CUSTOM_TIERS: CustomPrintTierOption[] = [
  {
    productId: 'custom-tee-oversized-240',
    name: 'Custom Print · 240 GSM Oversized Tee',
    fitStyle: 'Oversized 240 GSM',
    gsm: 240,
    gsmLabel: '240 GSM French Terry',
    unitPrice: 1499,
    department: 'MEN',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    description: 'Drop-shoulder heavyweight streetwear blank printed with your PNG artwork.',
  },
  {
    productId: 'custom-tee-regular-200',
    name: 'Custom Print · 200 GSM Classic Crew Tee',
    fitStyle: 'Classic Crew 200 GSM',
    gsm: 200,
    gsmLabel: '200 GSM Combed Cotton',
    unitPrice: 1299,
    department: 'MEN',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    description: 'Structured everyday regular-fit combed cotton tee with high-definition DTF print.',
  },
  {
    productId: 'custom-tee-kids-180',
    name: 'Custom Print · 180 GSM Kids Soft Tee',
    fitStyle: 'Kids Soft 180 GSM',
    gsm: 180,
    gsmLabel: '180 GSM Bio-Washed',
    unitPrice: 999,
    department: 'KIDS',
    sizes: ['4Y', '6Y', '8Y', '10Y', '12Y', '14Y'],
    description: 'Ultra-soft bio-washed kids tee printed with non-toxic custom PNG inks.',
  },
];

const DEFAULT_BLANK_COLORS: CustomPrintColorOption[] = [
  { name: 'Void Black', hex: '#111115', teeFill: '#18181f', teeStroke: '#30313d' },
  { name: 'Chalk White', hex: '#F5F4F0', teeFill: '#f1f0eb', teeStroke: '#d4d4d8' },
  { name: 'Ash Slate', hex: '#3B3D47', teeFill: '#3b3d47', teeStroke: '#525563' },
  { name: 'Crimson Oxide', hex: '#6E1418', teeFill: '#66161a', teeStroke: '#8d2429' },
];

const DEFAULT_PLACEMENTS = ['Front Oversized', 'Left Chest', 'Center Chest', 'Back Oversized'];

const DEFAULT_PRINT_SIZES: CustomPrintSizeOption[] = [
  { id: 'a4', name: 'A4', dimensions: '8.3 × 11.7 in', price: 200, previewScale: 0.65 },
  { id: 'a3', name: 'A3', dimensions: '11.7 × 16.5 in', price: 400, previewScale: 0.85 },
  { id: 'a2', name: 'A2', dimensions: '16.5 × 23.4 in', price: 500, previewScale: 1.0 },
];

export interface CustomDesignCartSubmission {
  product: Product;
  size: string;
  color: string;
  quantity: number;
  customMeta: {
    isCustomDesign: true;
    customDesignUrl: string;
    customDesignFilename: string;
    customPlacement: string;
    customPrintSize: string;
    customFitStyle: string;
    customNotes?: string;
  };
}

interface CustomPngDesignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCustomItem: (submission: CustomDesignCartSubmission, openCheckoutImmediately?: boolean) => void;
}

const PNG_HEADER_HEX = '89504e470d0a1a0a';

export const CustomPngDesignModal: React.FC<CustomPngDesignModalProps> = ({
  isOpen,
  onClose,
  onAddCustomItem,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tiers, setTiers] = useState<CustomPrintTierOption[]>(DEFAULT_CUSTOM_TIERS);
  const [blankColors, setBlankColors] = useState<CustomPrintColorOption[]>(DEFAULT_BLANK_COLORS);
  const [placements, setPlacements] = useState<string[]>(DEFAULT_PLACEMENTS);
  const [printSizes, setPrintSizes] = useState<CustomPrintSizeOption[]>(DEFAULT_PRINT_SIZES);
  const [showcaseEnabled, setShowcaseEnabled] = useState<boolean>(true);
  const [approvedGallery, setApprovedGallery] = useState<ApprovedGalleryItem[]>([]);

  const [selectedTierId, setSelectedTierId] = useState<string>(DEFAULT_CUSTOM_TIERS[0].productId);
  const [selectedColor, setSelectedColor] = useState<string>(DEFAULT_BLANK_COLORS[0].name);
  const [selectedPlacement, setSelectedPlacement] = useState<string>(DEFAULT_PLACEMENTS[0]);
  const [selectedPrintSizeId, setSelectedPrintSizeId] = useState<string>(DEFAULT_PRINT_SIZES[1].id);
  const [selectedSize, setSelectedSize] = useState<string>('L');
  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedArtwork, setUploadedArtwork] = useState<{
    url: string;
    previewUrl: string;
    filename: string;
    width: number;
    height: number;
    hasAlpha: boolean;
    sizeBytes: number;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void apiClient.getCustomDesignConfig().then((res) => {
      if (cancelled || !res.success || !res.data) return;

      if (Array.isArray(res.data.tiers) && res.data.tiers.length > 0) {
        const mappedTiers: CustomPrintTierOption[] = res.data.tiers.map((t) => ({
          productId: t.productId,
          name: t.name,
          fitStyle: t.fitStyle,
          gsm: Number(t.gsm || 220),
          gsmLabel: t.gsmLabel || `${t.gsm || 220} GSM Cotton`,
          unitPrice: Number.isFinite(Number(t.unitPrice)) ? Math.max(0, Number(t.unitPrice)) : 1299,
          department: t.department === 'KIDS' ? 'KIDS' : 'MEN',
          sizes: Array.isArray(t.allowedSizes) && t.allowedSizes.length > 0 ? t.allowedSizes : ['M', 'L', 'XL'],
          description: t.description || 'Custom printed blank tee.',
        }));
        setTiers(mappedTiers);
        setSelectedTierId((prev) =>
          mappedTiers.some((t) => t.productId === prev) ? prev : mappedTiers[0].productId
        );
      }

      if (Array.isArray(res.data.colors) && res.data.colors.length > 0) {
        const mappedColors: CustomPrintColorOption[] = res.data.colors.map((c) => ({
          name: c.name,
          hex: c.hex,
          teeFill: c.teeFill || c.hex,
          teeStroke: c.teeStroke || '#3f3f46',
        }));
        setBlankColors(mappedColors);
        setSelectedColor((prev) =>
          mappedColors.some((c) => c.name === prev) ? prev : mappedColors[0].name
        );
      }

      if (Array.isArray(res.data.placements) && res.data.placements.length > 0) {
        setPlacements(res.data.placements);
        setSelectedPlacement((prev) =>
          res.data!.placements.includes(prev) ? prev : res.data!.placements[0]
        );
      }

      if (Array.isArray(res.data.printSizes) && res.data.printSizes.length > 0) {
        const mappedPrintSizes: CustomPrintSizeOption[] = res.data.printSizes.map((s) => ({
          id: String(s.id || s.name),
          name: String(s.name || 'A3'),
          dimensions: String(s.dimensions || ''),
          price: Number.isFinite(Number(s.price)) ? Math.max(0, Number(s.price)) : 0,
          previewScale: Number.isFinite(Number(s.previewScale)) ? Number(s.previewScale) : 0.85,
        }));
        setPrintSizes(mappedPrintSizes);
        setSelectedPrintSizeId((prev) =>
          mappedPrintSizes.some((ps) => ps.id === prev) ? prev : mappedPrintSizes[0].id
        );
      }

      setShowcaseEnabled(res.data.showcaseEnabled !== false);
      setApprovedGallery(Array.isArray(res.data.approvedGallery) ? res.data.approvedGallery : []);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const activeTier = useMemo(
    () => tiers.find((t) => t.productId === selectedTierId) || tiers[0] || DEFAULT_CUSTOM_TIERS[0],
    [tiers, selectedTierId]
  );

  const activeColorObj = useMemo(
    () => blankColors.find((c) => c.name === selectedColor) || blankColors[0] || DEFAULT_BLANK_COLORS[0],
    [blankColors, selectedColor]
  );

  const activePrintSize = useMemo(
    () => printSizes.find((ps) => ps.id === selectedPrintSizeId) || printSizes[0] || DEFAULT_PRINT_SIZES[0],
    [printSizes, selectedPrintSizeId]
  );

  useEffect(() => {
    if (!activeTier.sizes.includes(selectedSize)) {
      setSelectedSize(activeTier.sizes[2] || activeTier.sizes[0]);
    }
  }, [activeTier, selectedSize]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const processPngFile = async (file: File) => {
    setUploadError(null);

    const lowerName = file.name.toLowerCase();
    const isPngType = file.type === 'image/png' || file.type === 'image/x-png';
    if (!isPngType && !lowerName.endsWith('.png')) {
      setUploadError('Only PNG (.png) files are accepted for custom apparel printing.');
      return;
    }
    if (lowerName.includes('.') && !lowerName.endsWith('.png')) {
      setUploadError('Invalid extension. Please upload an image exported in .png format.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('PNG file size must be 15 MB or smaller.');
      return;
    }

    try {
      const headerSlice = await file.slice(0, 8).arrayBuffer();
      const bytes = new Uint8Array(headerSlice);
      const hex = Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (hex !== PNG_HEADER_HEX) {
        setUploadError('This file is not a valid PNG image. Please export or save it as a true .png file.');
        return;
      }
    } catch {
      setUploadError('Could not read file header. Please try another PNG file.');
      return;
    }

    setIsUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read PNG file.'));
        reader.readAsDataURL(file);
      });

      const res = await apiClient.uploadCustomPngDesign({
        dataUrl,
        filename: file.name,
      });

      if (!res.success || !res.data?.url) {
        setUploadError(res.error || 'Server rejected PNG upload. Please check image dimensions (64px–6000px).');
        return;
      }

      setUploadedArtwork({
        url: res.data.url,
        previewUrl: dataUrl,
        filename: res.data.filename,
        width: res.data.width,
        height: res.data.height,
        hasAlpha: res.data.hasAlpha,
        sizeBytes: res.data.sizeBytes,
      });
    } catch (err: any) {
      setUploadError(err?.message || 'Unable to upload PNG design right now.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processPngFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processPngFile(file);
  };

  const buildSubmission = (): CustomDesignCartSubmission | null => {
    if (!uploadedArtwork?.url) {
      setUploadError('Please upload a PNG design file before adding to bag.');
      return null;
    }

    const printSizeLabel = activePrintSize.dimensions
      ? `${activePrintSize.name} (${activePrintSize.dimensions})`
      : activePrintSize.name;
    const effectiveUnitPrice = activeTier.unitPrice + activePrintSize.price;

    const customProduct: Product = {
      id: activeTier.productId,
      catalogNumber: 'CUSTOM',
      name: `${activeTier.name} (${selectedPlacement} · ${activePrintSize.name})`,
      department: activeTier.department,
      world: activeTier.department === 'KIDS' ? 'CUTE ADVENTURE' : 'STREET ANIME',
      franchise: 'Toriwear Originals',
      fit: activeTier.fitStyle,
      price: effectiveUnitPrice,
      originalPrice: effectiveUnitPrice,
      rating: 5,
      reviewsCount: 0,
      images: [uploadedArtwork.url],
      description: activeTier.description,
      storyQuote: 'Custom Print Modification Studio',
      drop: 'CUSTOM PNG PRINT',
      gsm: activeTier.gsm,
      fabric: activeTier.gsmLabel,
      neck: 'High-Ribbed Crewneck',
      sleeves: 'Half Sleeves',
      print: `Custom PNG Print · ${selectedPlacement} · ${printSizeLabel}`,
      colors: blankColors.map((c) => ({ name: c.name, hex: c.hex })),
      sizes: activeTier.sizes,
      inStock: true,
    };

    return {
      product: customProduct,
      size: selectedSize,
      color: selectedColor,
      quantity,
      customMeta: {
        isCustomDesign: true,
        customDesignUrl: uploadedArtwork.url,
        customDesignFilename: uploadedArtwork.filename,
        customPlacement: selectedPlacement,
        customPrintSize: printSizeLabel,
        customFitStyle: activeTier.fitStyle,
        customNotes: notes.trim() || undefined,
      },
    };
  };

  const handleSubmit = (openCheckoutImmediately: boolean) => {
    const sub = buildSubmission();
    if (!sub) return;
    onAddCustomItem(sub, openCheckoutImmediately);
    onClose();
  };

  const overlayBoxClass = (() => {
    switch (selectedPlacement) {
      case 'Left Chest':
        return 'top-[29%] left-[57%] w-[16%] h-[16%]';
      case 'Center Chest':
        return 'top-[29%] left-1/2 -translate-x-1/2 w-[28%] h-[24%]';
      case 'Back Oversized':
        return 'top-[26%] left-1/2 -translate-x-1/2 w-[38%] h-[42%]';
      case 'Front Oversized':
      default:
        return 'top-[27%] left-1/2 -translate-x-1/2 w-[36%] h-[40%]';
    }
  })();

  const effectiveUnitPrice = activeTier.unitPrice + activePrintSize.price;
  const totalLinePrice = effectiveUnitPrice * quantity;

  const modalContent = (
    <div
      style={{ zIndex: 9999 }}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-png-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-[#0e0f16] border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-4 border-b border-neutral-800 bg-[#141520] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-3 h-3" />
                CUSTOM PRINT STUDIO
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                PNG FORMAT ONLY
              </span>
            </div>
            <h2 id="custom-png-modal-title" className="mt-1 text-lg sm:text-xl font-heading font-bold text-white tracking-tight truncate">
              Upload Your Custom PNG Design
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Custom Print Studio"
            className="p-2 rounded-xl bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: T-Shirt Live Preview & PNG Upload Box */}
            <div className="lg:col-span-6 space-y-4">
              {/* Live T-Shirt Canvas */}
              <div className="relative rounded-2xl border border-neutral-800 bg-gradient-to-b from-[#171824] to-[#101119] p-4 sm:p-5 flex flex-col items-center justify-center min-h-[300px] sm:min-h-[340px]">
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/60 border border-neutral-800 text-[10px] font-mono text-neutral-300 uppercase tracking-wider">
                  {selectedPlacement === 'Back Oversized' ? 'BACK VIEW' : 'FRONT VIEW'} · {selectedColor} · {activePrintSize.name}
                </div>

                <div className="relative w-60 sm:w-68 aspect-[1/1.05] flex items-center justify-center">
                  {/* Crisp Vector Streetwear Tee Silhouette */}
                  <svg viewBox="0 0 320 330" className="w-full h-full drop-shadow-[0_18px_28px_rgba(0,0,0,0.65)]">
                    <path
                      d="M96 34 C115 48 135 55 160 55 C185 55 205 48 224 34 L286 64 L308 132 L262 152 L246 116 L246 296 L74 296 L74 116 L58 152 L12 132 L34 64 Z"
                      fill={activeColorObj.teeFill}
                      stroke={activeColorObj.teeStroke}
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                    />
                    {/* Crewneck Collar */}
                    <path
                      d="M114 38 C132 64 188 64 206 38"
                      fill="none"
                      stroke={activeColorObj.teeStroke}
                      strokeWidth="2"
                    />
                  </svg>

                  {/* Artwork Print Zone scaled dynamically by selected Design Print Size */}
                  <div
                    style={{
                      transform: `scale(${activePrintSize.previewScale})`,
                    }}
                    className={`absolute ${overlayBoxClass} origin-center flex items-center justify-center transition-all duration-300 ${
                      uploadedArtwork ? '' : 'border border-dashed border-neutral-500/45 rounded-lg bg-black/15'
                    }`}
                  >
                    {uploadedArtwork ? (
                      <img
                        src={uploadedArtwork.previewUrl}
                        alt="Uploaded custom PNG preview"
                        className="max-w-full max-h-full object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.4)]"
                      />
                    ) : (
                      <div className="text-center px-2">
                        <FileImage className="w-5 h-5 mx-auto text-neutral-400/70 mb-1" />
                        <span className="text-[9px] font-mono uppercase tracking-wider text-neutral-400/80 block">
                          {activePrintSize.name} PRINT
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Strict PNG Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-4 transition cursor-pointer ${
                  isDragging
                    ? 'border-white bg-white/10'
                    : uploadedArtwork
                      ? 'border-emerald-500/50 bg-emerald-950/20 hover:border-emerald-400'
                      : 'border-neutral-700 bg-neutral-900/60 hover:border-neutral-500'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl border border-neutral-700 bg-[linear-gradient(45deg,#1e1f29_25%,transparent_25%),linear-gradient(-45deg,#1e1f29_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#1e1f29_75%),linear-gradient(-45deg,transparent_75%,#1e1f29_75%)] bg-[length:12px_12px] bg-[position:0_0,0_6px,6px_-6px,-6px_0] flex items-center justify-center shrink-0 overflow-hidden">
                    {isUploading ? (
                      <Loader2 className="w-5 h-5 text-white animate-spin" />
                    ) : uploadedArtwork ? (
                      <img
                        src={uploadedArtwork.previewUrl}
                        alt={uploadedArtwork.filename}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Upload className="w-5 h-5 text-neutral-300" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    {isUploading ? (
                      <p className="text-xs font-sans font-semibold text-white">Validating & uploading PNG artwork...</p>
                    ) : uploadedArtwork ? (
                      <>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{uploadedArtwork.filename}</span>
                        </div>
                        <p className="text-[11px] font-mono text-neutral-400 mt-0.5 tabular-nums">
                          {uploadedArtwork.width}×{uploadedArtwork.height}px · {Math.round(uploadedArtwork.sizeBytes / 1024)} KB ·{' '}
                          {uploadedArtwork.hasAlpha ? 'Transparent Alpha' : 'Solid PNG'}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-sans font-semibold text-white">
                          Click or drop your PNG design here
                        </p>
                        <p className="text-[11px] font-sans text-neutral-400 mt-0.5">
                          Strict PNG (.png) up to 15 MB · Transparent backgrounds recommended
                        </p>
                      </>
                    )}
                  </div>

                  <span className="px-3 py-1.5 rounded-lg bg-neutral-800 border border-neutral-700 text-[11px] font-sans font-semibold text-neutral-200 whitespace-nowrap shrink-0">
                    {uploadedArtwork ? 'Replace PNG' : 'Choose PNG'}
                  </span>
                </div>
              </div>

              {uploadError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            {/* Right: Fit, Color, Placement, Size & Modification Notes */}
            <div className="lg:col-span-6 space-y-4">
              {/* Blank Apparel Tier */}
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-2">
                  1. Select T-Shirt Blank & Fabric
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {tiers.map((tier) => {
                    const active = tier.productId === activeTier.productId;
                    return (
                      <button
                        key={tier.productId}
                        type="button"
                        onClick={() => setSelectedTierId(tier.productId)}
                        className={`text-left px-3.5 py-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                          active
                            ? 'border-white bg-white/[0.08] text-white'
                            : 'border-neutral-800 bg-neutral-900/50 text-neutral-300 hover:border-neutral-600'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-sans font-semibold text-white">{tier.fitStyle}</div>
                          <div className="text-[11px] text-neutral-400 truncate">{tier.description}</div>
                        </div>
                        <span className="text-sm font-sans font-bold text-white tabular-nums shrink-0">
                          ₹{tier.unitPrice.toLocaleString('en-IN')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color & Placement */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-2">
                    2. T-Shirt Color
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {blankColors.map((color) => {
                      const active = color.name === selectedColor;
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() => setSelectedColor(color.name)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-sans flex items-center gap-2 transition cursor-pointer ${
                            active
                              ? 'border-white bg-white/10 text-white font-semibold'
                              : 'border-neutral-800 bg-neutral-900/60 text-neutral-300 hover:border-neutral-600'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-neutral-500/60 shrink-0"
                            style={{ backgroundColor: color.hex }}
                          />
                          <span>{color.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-2">
                    3. Print Placement
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {placements.map((place) => {
                      const active = place === selectedPlacement;
                      return (
                        <button
                          key={place}
                          type="button"
                          onClick={() => setSelectedPlacement(place)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-sans transition cursor-pointer truncate ${
                            active
                              ? 'border-white bg-white/10 text-white font-semibold'
                              : 'border-neutral-800 bg-neutral-900/60 text-neutral-300 hover:border-neutral-600'
                          }`}
                        >
                          {place}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Design Print Size (A4 / A3 / A2 with dynamic pricing) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    4. Select Design Print Size
                  </label>
                  <span className="text-[11px] font-mono text-amber-300/90 tabular-nums">
                    +₹{activePrintSize.price.toLocaleString('en-IN')} print charge
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {printSizes.map((ps) => {
                    const active = ps.id === activePrintSize.id;
                    return (
                      <button
                        key={ps.id}
                        type="button"
                        onClick={() => setSelectedPrintSizeId(ps.id)}
                        className={`text-left px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                          active
                            ? 'border-white bg-white/[0.1] text-white'
                            : 'border-neutral-800 bg-neutral-900/50 text-neutral-300 hover:border-neutral-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-sans font-bold text-white truncate">{ps.name}</span>
                          <span className="text-xs font-sans font-bold text-amber-300 tabular-nums shrink-0">
                            +₹{ps.price.toLocaleString('en-IN')}
                          </span>
                        </div>
                        {ps.dimensions && (
                          <div className="text-[10px] font-mono text-neutral-400 mt-0.5 truncate">
                            {ps.dimensions}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* T-Shirt Size & Quantity */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-2">
                    5. T-Shirt Size
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {activeTier.sizes.map((sz) => {
                      const active = sz === selectedSize;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setSelectedSize(sz)}
                          className={`min-w-[40px] px-2.5 py-1.5 rounded-lg border text-xs font-sans font-semibold transition cursor-pointer ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-neutral-800 bg-neutral-900/60 text-neutral-300 hover:border-neutral-600'
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-2">
                    Qty
                  </label>
                  <div className="inline-flex items-center border border-neutral-700 bg-neutral-900 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="px-2.5 py-2 text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-xs font-sans font-bold text-white tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                      className="px-2.5 py-2 text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Modification / Print Notes */}
              <div>
                <label
                  htmlFor="custom-print-notes"
                  className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  6. Modification Instructions (Optional)
                </label>
                <textarea
                  id="custom-print-notes"
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Center print 3 inches below collar, keep PNG background transparent."
                  className="w-full rounded-xl bg-neutral-950 border border-neutral-800 px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-500 resize-none"
                />
              </div>

              {/* Live Price Breakdown */}
              <div className="px-3.5 py-2 rounded-xl bg-neutral-900/70 border border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-300 tabular-nums">
                <span>
                  Blank ₹{activeTier.unitPrice.toLocaleString('en-IN')} + {activePrintSize.name} Print ₹
                  {activePrintSize.price.toLocaleString('en-IN')}
                </span>
                <span className="text-white font-bold">
                  Unit ₹{effectiveUnitPrice.toLocaleString('en-IN')}
                </span>
              </div>

              {/* Action Buttons */}
              <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={isUploading || !uploadedArtwork}
                  onClick={() => handleSubmit(false)}
                  className="flex-1 py-3 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-45 disabled:cursor-not-allowed text-white border border-neutral-700 font-sans font-semibold text-xs uppercase tracking-[0.06em] transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Add to Bag · ₹{totalLinePrice.toLocaleString('en-IN')}</span>
                </button>
                <button
                  type="button"
                  disabled={isUploading || !uploadedArtwork}
                  onClick={() => handleSubmit(true)}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#FF2028] hover:bg-[#e01e25] disabled:opacity-45 disabled:cursor-not-allowed text-white font-sans font-bold text-xs uppercase tracking-[0.06em] transition flex items-center justify-center gap-2 cursor-pointer shadow-lg whitespace-nowrap"
                >
                  <span>Order Custom Tee · ₹{totalLinePrice.toLocaleString('en-IN')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Approved Customer Prints Showcase */}
          {showcaseEnabled && approvedGallery.length > 0 && (
            <div className="pt-4 border-t border-neutral-800">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-wider text-neutral-300 font-semibold">
                    Approved Customer Prints
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    Community PNG artwork printed and approved by TORI Studio
                  </p>
                </div>
                <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  {approvedGallery.length} verified
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-1">
                {approvedGallery.map((item) => (
                  <div
                    key={item.id}
                    className="w-48 shrink-0 rounded-xl border border-neutral-800 bg-neutral-900/60 overflow-hidden"
                  >
                    <div className="h-28 bg-[linear-gradient(45deg,#191a24_25%,transparent_25%),linear-gradient(-45deg,#191a24_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#191a24_75%),linear-gradient(-45deg,transparent_75%,#191a24_75%)] bg-[length:12px_12px] bg-[position:0_0,0_6px,6px_-6px,-6px_0] bg-[#12131c] flex items-center justify-center p-2.5 relative">
                      <img
                        src={item.designUrl}
                        alt={item.title}
                        className="max-h-full max-w-full object-contain drop-shadow"
                      />
                      {item.status === 'FEATURED' && (
                        <span className="absolute top-1.5 right-1.5 text-amber-400" title="Featured">
                          <Star className="w-3.5 h-3.5 fill-amber-400" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                      <div className="text-[10px] text-neutral-400 truncate mt-0.5">
                        {[item.customerDisplayName, item.fitStyle, item.color].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};
