import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileImage,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAdmin } from '../AdminDataContext';
import { apiClient } from '../../services/apiClient';
import { getSessionToken } from '../services/platformService';

type SubmissionStatus = 'PENDING_REVIEW' | 'APPROVED' | 'FEATURED' | 'HIDDEN';

interface CustomPrintTier {
  productId: string;
  name: string;
  fitStyle: string;
  gsm: number;
  gsmLabel: string;
  unitPrice: number;
  department: 'MEN' | 'KIDS';
  skuPrefix?: string;
  allowedSizes: string[];
  description: string;
  enabled: boolean;
}

interface CustomPrintColor {
  name: string;
  hex: string;
  teeFill?: string;
  teeStroke?: string;
  enabled: boolean;
}

interface CustomPrintSize {
  id: string;
  name: string;
  dimensions: string;
  price: number;
  previewScale: number;
  enabled: boolean;
}

interface CustomStudioConfig {
  tiers: CustomPrintTier[];
  colors: CustomPrintColor[];
  placements: string[];
  printSizes: CustomPrintSize[];
  showcaseEnabled: boolean;
}

interface GallerySubmission {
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
  status: SubmissionStatus;
  curatedByAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

const PNG_HEADER_HEX = '89504e470d0a1a0a';

const CHECKERBOARD_STYLE_CLASS =
  'bg-[linear-gradient(45deg,#e2e8f0_25%,transparent_25%),linear-gradient(-45deg,#e2e8f0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#e2e8f0_75%),linear-gradient(-45deg,transparent_75%,#e2e8f0_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0] bg-slate-100';

const STATUS_META: Record<SubmissionStatus, { label: string; dot: string; text: string }> = {
  FEATURED: { label: 'Featured Showcase', dot: 'bg-amber-500', text: 'text-amber-700' },
  APPROVED: { label: 'Approved Showcase', dot: 'bg-emerald-500', text: 'text-emerald-700' },
  PENDING_REVIEW: { label: 'Pending Review', dot: 'bg-slate-400', text: 'text-slate-600' },
  HIDDEN: { label: 'Hidden', dot: 'bg-red-500', text: 'text-red-600' },
};

function sanitizeClientHex(raw: string): string {
  const clean = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  return '#111115';
}

export const CustomPngGalleryView: React.FC = () => {
  const { showToast } = useAdmin();

  const [activeTab, setActiveTab] = useState<'GALLERY' | 'PRICING'>('GALLERY');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<GallerySubmission[]>([]);
  const [summary, setSummary] = useState({ total: 0, approved: 0, featured: 0, pending: 0, hidden: 0 });
  const [savedConfig, setSavedConfig] = useState<CustomStudioConfig | null>(null);
  const [draftConfig, setDraftConfig] = useState<CustomStudioConfig | null>(null);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Gallery filter & search state
  const [statusFilter, setStatusFilter] = useState<'ALL' | SubmissionStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busySubId, setBusySubId] = useState<string | null>(null);

  // Inline edit state
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    customerDisplayName: string;
    fitStyle: string;
    color: string;
    placement: string;
  }>({ title: '', customerDisplayName: '', fitStyle: '', color: '', placement: '' });

  // Inspect modal state
  const [inspectedSub, setInspectedSub] = useState<GallerySubmission | null>(null);

  // Curated admin upload modal state
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isUploadingPng, setIsUploadingPng] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [curatedUpload, setCuratedUpload] = useState<{
    url: string;
    previewUrl: string;
    filename: string;
  } | null>(null);
  const [curatedForm, setCuratedForm] = useState<{
    title: string;
    customerDisplayName: string;
    fitStyle: string;
    color: string;
    placement: string;
    status: 'APPROVED' | 'FEATURED';
  }>({
    title: '',
    customerDisplayName: 'TORI Studio Creator',
    fitStyle: 'Oversized 240 GSM',
    color: 'Void Black',
    placement: 'Front Oversized',
    status: 'APPROVED',
  });
  const [isSubmittingCurated, setIsSubmittingCurated] = useState(false);
  const curatedFileInputRef = useRef<HTMLInputElement>(null);

  // Pricing & Colors draft helper inputs
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [gsmInputs, setGsmInputs] = useState<Record<string, string>>({});
  const [printSizePriceInputs, setPrintSizePriceInputs] = useState<Record<string, string>>({});
  const [newPlacementText, setNewPlacementText] = useState('');
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#1F2937');

  const fetchStudio = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const token = getSessionToken();
    const res = await apiClient.getAdminCustomDesignStudio(token);
    if (!res.success || !res.data) {
      setLoadError(res.error || 'Failed to load custom PNG studio configuration.');
      setIsLoading(false);
      return;
    }

    const cfg: CustomStudioConfig = {
      tiers: (res.data.config?.tiers || []).map((t: any) => ({
        ...t,
        gsm: Number(t.gsm || 220),
        unitPrice: Number.isFinite(Number(t.unitPrice)) ? Math.max(0, Number(t.unitPrice)) : 1299,
        allowedSizes: Array.isArray(t.allowedSizes) ? t.allowedSizes : ['M', 'L', 'XL'],
        enabled: t.enabled !== false,
      })),
      colors: (res.data.config?.colors || []).map((c: any) => ({
        ...c,
        hex: sanitizeClientHex(c.hex || '#111115'),
        enabled: c.enabled !== false,
      })),
      placements: Array.isArray(res.data.config?.placements) ? res.data.config.placements : ['Front Oversized'],
      printSizes: Array.isArray(res.data.config?.printSizes) && res.data.config.printSizes.length > 0
        ? res.data.config.printSizes.map((s: any) => ({
            id: String(s.id || s.name),
            name: String(s.name || 'A3'),
            dimensions: String(s.dimensions || ''),
            price: Number.isFinite(Number(s.price)) ? Math.max(0, Number(s.price)) : 0,
            previewScale: Number.isFinite(Number(s.previewScale)) ? Number(s.previewScale) : 0.85,
            enabled: s.enabled !== false,
          }))
        : [
            { id: 'a4', name: 'A4', dimensions: '8.3 × 11.7 in', price: 200, previewScale: 0.65, enabled: true },
            { id: 'a3', name: 'A3', dimensions: '11.7 × 16.5 in', price: 400, previewScale: 0.85, enabled: true },
            { id: 'a2', name: 'A2', dimensions: '16.5 × 23.4 in', price: 500, previewScale: 1.0, enabled: true },
          ],
      showcaseEnabled: res.data.config?.showcaseEnabled !== false,
    };

    const nextPriceInputs: Record<string, string> = {};
    const nextGsmInputs: Record<string, string> = {};
    const nextPrintSizePriceInputs: Record<string, string> = {};
    for (const tier of cfg.tiers) {
      nextPriceInputs[tier.productId] = String(tier.unitPrice);
      nextGsmInputs[tier.productId] = String(tier.gsm);
    }
    for (const ps of cfg.printSizes) {
      nextPrintSizePriceInputs[ps.id] = String(ps.price);
    }
    setPriceInputs(nextPriceInputs);
    setGsmInputs(nextGsmInputs);
    setPrintSizePriceInputs(nextPrintSizePriceInputs);
    setSavedConfig(cfg);
    setDraftConfig(JSON.parse(JSON.stringify(cfg)));
    setSubmissions(Array.isArray(res.data.submissions) ? res.data.submissions : []);
    setSummary(res.data.summary || { total: 0, approved: 0, featured: 0, pending: 0, hidden: 0 });

    if (cfg.tiers[0] && cfg.colors[0] && cfg.placements[0]) {
      setCuratedForm((prev) => ({
        ...prev,
        fitStyle: prev.fitStyle || cfg.tiers[0].fitStyle,
        color: prev.color || cfg.colors[0].name,
        placement: prev.placement || cfg.placements[0],
      }));
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    void fetchStudio();
  }, [fetchStudio]);

  const hasUnsavedConfigChanges = useMemo(() => {
    if (!savedConfig || !draftConfig) return false;
    return JSON.stringify(savedConfig) !== JSON.stringify(draftConfig);
  }, [savedConfig, draftConfig]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.customerDisplayName.toLowerCase().includes(q) ||
        (s.orderNumber || '').toLowerCase().includes(q) ||
        (s.color || '').toLowerCase().includes(q) ||
        (s.fitStyle || '').toLowerCase().includes(q)
      );
    });
  }, [submissions, statusFilter, searchQuery]);

  const handleModerateStatus = async (sub: GallerySubmission, nextStatus: SubmissionStatus) => {
    setBusySubId(sub.id);
    const res = await apiClient.moderateAdminCustomSubmission(
      sub.id,
      { status: nextStatus },
      getSessionToken()
    );
    setBusySubId(null);
    if (!res.success) {
      showToast(res.error || 'Could not update submission status');
      return;
    }
    showToast(`Marked "${sub.title}" as ${STATUS_META[nextStatus].label}`);
    await fetchStudio();
  };

  const startInlineEdit = (sub: GallerySubmission) => {
    setEditingSubId(sub.id);
    setEditDraft({
      title: sub.title,
      customerDisplayName: sub.customerDisplayName,
      fitStyle: sub.fitStyle || '',
      color: sub.color || '',
      placement: sub.placement || '',
    });
  };

  const saveInlineEdit = async (subId: string) => {
    setBusySubId(subId);
    const res = await apiClient.moderateAdminCustomSubmission(subId, editDraft, getSessionToken());
    setBusySubId(null);
    if (!res.success) {
      showToast(res.error || 'Failed to save submission details');
      return;
    }
    setEditingSubId(null);
    showToast('Updated submission metadata');
    await fetchStudio();
  };

  const handleCuratedPngUpload = async (file: File) => {
    setUploadError(null);
    if (!file.name.toLowerCase().endsWith('.png')) {
      setUploadError('Only .png artwork files are permitted.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('PNG size must be 15 MB or smaller.');
      return;
    }
    try {
      const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const hex = Array.from(header).map((b) => b.toString(16).padStart(2, '0')).join('');
      if (hex !== PNG_HEADER_HEX) {
        setUploadError('File content does not match PNG format.');
        return;
      }
    } catch {
      setUploadError('Unable to read PNG file header.');
      return;
    }

    setIsUploadingPng(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read PNG file'));
        reader.readAsDataURL(file);
      });
      const res = await apiClient.uploadCustomPngDesign({ dataUrl, filename: file.name });
      if (!res.success || !res.data?.url) {
        setUploadError(res.error || 'PNG upload rejected.');
        return;
      }
      setCuratedUpload({ url: res.data.url, previewUrl: dataUrl, filename: res.data.filename });
      if (!curatedForm.title.trim()) {
        setCuratedForm((prev) => ({
          ...prev,
          title: file.name.replace(/\.png$/i, '').replace(/[_-]+/g, ' '),
        }));
      }
    } catch (err: any) {
      setUploadError(err?.message || 'Upload failed.');
    } finally {
      setIsUploadingPng(false);
    }
  };

  const handlePublishCuratedGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curatedUpload?.url) {
      setUploadError('Please upload a PNG artwork file first.');
      return;
    }
    setIsSubmittingCurated(true);
    const res = await apiClient.addAdminCustomGalleryEntry(
      {
        designUrl: curatedUpload.url,
        filename: curatedUpload.filename,
        title: curatedForm.title.trim() || 'Featured Custom Print',
        customerDisplayName: curatedForm.customerDisplayName.trim() || 'TORI Creator',
        fitStyle: curatedForm.fitStyle,
        color: curatedForm.color,
        placement: curatedForm.placement,
        status: curatedForm.status,
      },
      getSessionToken()
    );
    setIsSubmittingCurated(false);
    if (!res.success) {
      setUploadError(res.error || 'Failed to publish curated PNG.');
      return;
    }
    showToast('Added PNG artwork to Customer Gallery');
    setIsUploadModalOpen(false);
    setCuratedUpload(null);
    setUploadError(null);
    setCuratedForm((prev) => ({ ...prev, title: '' }));
    await fetchStudio();
  };

  // Config mutators for Tab B (Pricing & Colors)
  const updateTier = (idx: number, patch: Partial<CustomPrintTier>) => {
    setDraftConfig((prev) => {
      if (!prev) return prev;
      const nextTiers = prev.tiers.map((t, i) => (i === idx ? { ...t, ...patch } : t));
      return { ...prev, tiers: nextTiers };
    });
  };

  const addBlankTier = () => {
    const newId = `custom-tee-tier-${Date.now().toString(36).slice(-4)}`;
    setDraftConfig((prev) => {
      if (!prev) return prev;
      const nextIdx = prev.tiers.length + 1;
      const newTier: CustomPrintTier = {
        productId: newId,
        name: `Custom Print · Drop Tee ${nextIdx}`,
        fitStyle: `Relaxed 220 GSM`,
        gsm: 220,
        gsmLabel: '220 GSM Combed Cotton',
        unitPrice: 1399,
        department: 'MEN',
        skuPrefix: `TORI-CUST-T${nextIdx}`,
        allowedSizes: ['S', 'M', 'L', 'XL'],
        description: 'Custom printed heavyweight blank T-shirt.',
        enabled: true,
      };
      return { ...prev, tiers: [...prev.tiers, newTier] };
    });
    setPriceInputs((prev) => ({ ...prev, [newId]: '1399' }));
    setGsmInputs((prev) => ({ ...prev, [newId]: '220' }));
  };

  const removeTier = (idx: number) => {
    setDraftConfig((prev) => {
      if (!prev || prev.tiers.length <= 1) return prev;
      return { ...prev, tiers: prev.tiers.filter((_, i) => i !== idx) };
    });
  };

  const updateColor = (idx: number, patch: Partial<CustomPrintColor>) => {
    setDraftConfig((prev) => {
      if (!prev) return prev;
      const nextColors = prev.colors.map((c, i) => (i === idx ? { ...c, ...patch } : c));
      return { ...prev, colors: nextColors };
    });
  };

  const addBlankColor = () => {
    const cleanName = newColorName.trim();
    if (!cleanName) {
      showToast('Enter a color name before adding.');
      return;
    }
    const cleanHex = sanitizeClientHex(newColorHex);
    setDraftConfig((prev) => {
      if (!prev) return prev;
      if (prev.colors.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
        showToast('That color name already exists.');
        return prev;
      }
      return {
        ...prev,
        colors: [...prev.colors, { name: cleanName, hex: cleanHex, teeFill: cleanHex, enabled: true }],
      };
    });
    setNewColorName('');
  };

  const removeColor = (idx: number) => {
    setDraftConfig((prev) => {
      if (!prev || prev.colors.length <= 1) return prev;
      return { ...prev, colors: prev.colors.filter((_, i) => i !== idx) };
    });
  };

  const addPlacement = () => {
    const clean = newPlacementText.trim();
    if (!clean) return;
    setDraftConfig((prev) => {
      if (!prev) return prev;
      if (prev.placements.some((p) => p.toLowerCase() === clean.toLowerCase())) return prev;
      return { ...prev, placements: [...prev.placements, clean] };
    });
    setNewPlacementText('');
  };

  const removePlacement = (idx: number) => {
    setDraftConfig((prev) => {
      if (!prev || prev.placements.length <= 1) return prev;
      return { ...prev, placements: prev.placements.filter((_, i) => i !== idx) };
    });
  };

  const updatePrintSize = (idx: number, patch: Partial<CustomPrintSize>) => {
    setDraftConfig((prev) => {
      if (!prev) return prev;
      const nextSizes = prev.printSizes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
      return { ...prev, printSizes: nextSizes };
    });
  };

  const addPrintSize = () => {
    const newId = `ps-${Date.now().toString(36).slice(-4)}`;
    setDraftConfig((prev) => {
      if (!prev) return prev;
      const newSize: CustomPrintSize = {
        id: newId,
        name: `Custom Size ${prev.printSizes.length + 1}`,
        dimensions: '10 × 12 in',
        price: 300,
        previewScale: 0.78,
        enabled: true,
      };
      return { ...prev, printSizes: [...prev.printSizes, newSize] };
    });
    setPrintSizePriceInputs((prev) => ({ ...prev, [newId]: '300' }));
  };

  const removePrintSize = (idx: number) => {
    setDraftConfig((prev) => {
      if (!prev || prev.printSizes.length <= 1) return prev;
      return { ...prev, printSizes: prev.printSizes.filter((_, i) => i !== idx) };
    });
  };

  const handleSaveConfig = async () => {
    if (!draftConfig) return;
    if (!draftConfig.tiers.some((t) => t.enabled)) {
      showToast('Keep at least one T-shirt blank tier enabled.');
      return;
    }
    if (!draftConfig.colors.some((c) => c.enabled)) {
      showToast('Keep at least one blank T-shirt color enabled.');
      return;
    }
    if (!draftConfig.printSizes.some((s) => s.enabled)) {
      showToast('Keep at least one design print size enabled.');
      return;
    }

    const sanitizedTiers = draftConfig.tiers.map((t) => {
      const rawPrice = priceInputs[t.productId];
      const rawGsm = gsmInputs[t.productId];
      const finalPrice =
        rawPrice !== undefined
          ? rawPrice === ''
            ? 0
            : Math.max(0, Math.min(999999, Number(rawPrice)))
          : Math.max(0, Math.min(999999, Number(t.unitPrice ?? 0)));
      const finalGsm =
        rawGsm !== undefined
          ? rawGsm === ''
            ? 200
            : Math.max(120, Math.min(450, Number(rawGsm)))
          : Math.max(120, Math.min(450, Number(t.gsm || 200)));
      return {
        ...t,
        unitPrice: finalPrice,
        gsm: finalGsm,
      };
    });

    const sanitizedPrintSizes = draftConfig.printSizes.map((s) => {
      const rawSizePrice = printSizePriceInputs[s.id];
      const finalSizePrice =
        rawSizePrice !== undefined
          ? rawSizePrice === ''
            ? 0
            : Math.max(0, Math.min(999999, Number(rawSizePrice)))
          : Math.max(0, Math.min(999999, Number(s.price ?? 0)));
      return {
        ...s,
        price: finalSizePrice,
      };
    });

    setIsSavingConfig(true);
    const res = await apiClient.updateAdminCustomDesignConfig(
      {
        tiers: sanitizedTiers,
        colors: draftConfig.colors,
        placements: draftConfig.placements,
        printSizes: sanitizedPrintSizes,
        showcaseEnabled: draftConfig.showcaseEnabled,
      },
      getSessionToken()
    );
    setIsSavingConfig(false);

    if (!res.success) {
      showToast(res.error || 'Failed to save custom studio pricing & colors.');
      return;
    }
    showToast('Saved custom T-shirt pricing, colors, and showcase settings');
    await fetchStudio();
  };

  const colorHexLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of draftConfig?.colors || []) {
      map.set(c.name.toLowerCase(), c.hex);
    }
    return map;
  }, [draftConfig]);

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header & Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-500">
            <Palette className="w-3.5 h-3.5 text-red-600" />
            <span>Custom Print Studio · Moderation & Pricing</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Customer PNG Gallery & Print Studio
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Review and showcase customer-submitted PNG designs, and edit blank T-shirt pricing, colors, sizes, and print placements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setActiveTab('GALLERY')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'GALLERY'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer Gallery ({summary.total})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PRICING')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'PRICING'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Pricing & Colors</span>
              {hasUnsavedConfigChanges && (
                <span className="w-2 h-2 rounded-full bg-amber-500" title="Unsaved changes" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void fetchStudio()}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer"
            title="Refresh gallery & configuration"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab('GALLERY');
            setStatusFilter('ALL');
          }}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">Total PNG Submissions</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.total}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Orders + Curated Studio</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('GALLERY');
            setStatusFilter('APPROVED');
          }}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700">Approved Showcase</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.approved + summary.featured}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Visible to storefront shoppers</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('GALLERY');
            setStatusFilter('FEATURED');
          }}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-wider text-amber-700">Featured Picks</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.featured}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Highlighted in studio showcase</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('GALLERY');
            setStatusFilter('PENDING_REVIEW');
          }}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">Pending Moderation</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.pending}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Awaiting gallery approval</div>
        </button>
      </div>

      {loadError && (
        <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchStudio()}
            className="px-3 py-1 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading && !draftConfig ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 flex items-center justify-center gap-3 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-red-600" />
          <span>Loading Custom Print Studio & Customer Gallery...</span>
        </div>
      ) : activeTab === 'GALLERY' ? (
        /* TAB A: CUSTOMER GALLERY & MODERATION */
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `All (${summary.total})` },
                  { id: 'APPROVED', label: `Approved (${summary.approved})` },
                  { id: 'FEATURED', label: `Featured (${summary.featured})` },
                  { id: 'PENDING_REVIEW', label: `Pending (${summary.pending})` },
                  { id: 'HIDDEN', label: `Hidden (${summary.hidden})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-red-600 text-white font-semibold shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search design, creator, order..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-400"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setUploadError(null);
                  setIsUploadModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Curate PNG Artwork</span>
              </button>
            </div>
          </div>

          {/* Gallery Grid */}
          {filteredSubmissions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <FileImage className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-slate-900">
                No custom PNG submissions match this view
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Customer custom PNG orders automatically appear here for review, or you can curate an approved PNG showcase design directly.
              </p>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition cursor-pointer inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload PNG to Gallery</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredSubmissions.map((sub) => {
                const statusInfo = STATUS_META[sub.status] || STATUS_META.PENDING_REVIEW;
                const isEditing = editingSubId === sub.id;
                const isBusy = busySubId === sub.id;
                const swatchHex = colorHexLookup.get((sub.color || '').toLowerCase()) || '#111115';

                return (
                  <div
                    key={sub.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    {/* Artwork Checkerboard Preview Stage */}
                    <div className={`relative h-56 ${CHECKERBOARD_STYLE_CLASS} border-b border-slate-200 flex items-center justify-center p-5`}>
                      <img
                        src={sub.designUrl}
                        alt={sub.title}
                        className="max-h-full max-w-full object-contain drop-shadow-md cursor-pointer"
                        onClick={() => setInspectedSub(sub)}
                      />

                      {/* Corner Status Indicator */}
                      <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-2 py-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-800">
                        <span className={`w-2 h-2 rounded-full ${statusInfo.dot}`} />
                        <span className={statusInfo.text}>{statusInfo.label}</span>
                      </div>

                      {/* Quick Inspect / Download */}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectedSub(sub)}
                          title="Inspect full resolution PNG"
                          className="p-1.5 rounded-lg bg-white/95 border border-slate-200 text-slate-700 hover:text-slate-900 shadow-2xs cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={sub.designUrl}
                          download={sub.filename || `${sub.id}.png`}
                          title="Download raw PNG file"
                          className="p-1.5 rounded-lg bg-white/95 border border-slate-200 text-slate-700 hover:text-slate-900 shadow-2xs cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      {/* Bottom Color Swatch Tag */}
                      {sub.color && (
                        <div className="absolute bottom-3 left-3 bg-white/95 border border-slate-200 rounded-lg px-2 py-1 flex items-center gap-1.5 text-[11px] text-slate-700 font-medium">
                          <span
                            className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                            style={{ backgroundColor: swatchHex }}
                          />
                          <span>{sub.color}</span>
                        </div>
                      )}
                    </div>

                    {/* Metadata & Controls */}
                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                              Showcase Title
                            </label>
                            <input
                              type="text"
                              value={editDraft.title}
                              onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                              Creator Display Name
                            </label>
                            <input
                              type="text"
                              value={editDraft.customerDisplayName}
                              onChange={(e) =>
                                setEditDraft((d) => ({ ...d, customerDisplayName: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editDraft.color}
                              onChange={(e) => setEditDraft((d) => ({ ...d, color: e.target.value }))}
                              placeholder="Tee Color"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                            />
                            <input
                              type="text"
                              value={editDraft.placement}
                              onChange={(e) => setEditDraft((d) => ({ ...d, placement: e.target.value }))}
                              placeholder="Placement"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                            />
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void saveInlineEdit(sub.id)}
                              className="flex-1 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                            >
                              Save Details
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSubId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-1">
                              {sub.title}
                            </h3>
                            <button
                              type="button"
                              onClick={() => startInlineEdit(sub)}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                              title="Edit title & creator details"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="text-xs text-slate-600">
                            By <span className="font-semibold text-slate-800">{sub.customerDisplayName}</span>
                            {sub.orderNumber ? ` · Order #${sub.orderNumber}` : ' · Curated Studio'}
                          </div>

                          <div className="text-[11px] font-mono text-slate-500">
                            {[
                              sub.fitStyle,
                              sub.placement,
                              sub.printSize ? `Print ${sub.printSize}` : null,
                              sub.size ? `Size ${sub.size}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>

                          {sub.notes && (
                            <p className="text-xs text-slate-500 line-clamp-2 pt-1 border-t border-slate-100">
                              “{sub.notes}”
                            </p>
                          )}
                        </div>
                      )}

                      {/* Moderation Actions */}
                      <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy || sub.status === 'APPROVED'}
                          onClick={() => void handleModerateStatus(sub, 'APPROVED')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                            sub.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                              : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Approve</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || sub.status === 'FEATURED'}
                          onClick={() => void handleModerateStatus(sub, 'FEATURED')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                            sub.status === 'FEATURED'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200 cursor-default'
                              : 'bg-slate-50 hover:bg-amber-50 text-slate-700 hover:text-amber-800 border border-slate-200'
                          }`}
                        >
                          <Star className="w-3 h-3" />
                          <span>Feature</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || sub.status === 'HIDDEN'}
                          onClick={() => void handleModerateStatus(sub, 'HIDDEN')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                            sub.status === 'HIDDEN'
                              ? 'bg-red-50 text-red-700 border border-red-200 cursor-default'
                              : 'bg-slate-50 hover:bg-red-50 text-slate-700 hover:text-red-700 border border-slate-200'
                          }`}
                        >
                          <EyeOff className="w-3 h-3" />
                          <span>Hide</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* TAB B: PRICING, BLANK TIERS, COLORS & PLACEMENTS EDITOR */
        draftConfig && (
          <div className="space-y-6">
            {/* Storefront Showcase Visibility Toggle */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Public Storefront Customer Gallery
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  When enabled, Approved and Featured customer PNG submissions appear inside the storefront Custom Print Studio for inspiration.
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={draftConfig.showcaseEnabled}
                  onChange={(e) =>
                    setDraftConfig((prev) =>
                      prev ? { ...prev, showcaseEnabled: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-800">
                  {draftConfig.showcaseEnabled ? 'Showcase Enabled' : 'Showcase Paused'}
                </span>
              </label>
            </div>

            {/* Section 1: Blank T-Shirt Tiers & Pricing */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Blank T-Shirt Pricing, Fits & Sizes
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prices saved here apply live to the storefront Custom PNG Print Studio and are enforced during server checkout calculation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addBlankTier}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer self-start"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Blank Tier</span>
                </button>
              </div>

              <div className="space-y-4">
                {draftConfig.tiers.map((tier, idx) => (
                  <div
                    key={tier.productId}
                    className={`rounded-xl border p-4 space-y-3 transition ${
                      tier.enabled
                        ? 'border-slate-200 bg-slate-50/60'
                        : 'border-slate-200 bg-slate-100/80 opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tier.enabled}
                            onChange={(e) => updateTier(idx, { enabled: e.target.checked })}
                            className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                          />
                          <span className="text-xs font-semibold text-slate-900">
                            {tier.enabled ? 'Active on Storefront' : 'Disabled'}
                          </span>
                        </label>
                        <span className="text-[11px] font-mono text-slate-400">
                          ID: {tier.productId}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-slate-900 tabular-nums">
                          ₹{Number(tier.unitPrice || 0).toLocaleString('en-IN')}
                        </span>
                        {draftConfig.tiers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeTier(idx)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                            title="Remove tier"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-4">
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                          Display Title
                        </label>
                        <input
                          type="text"
                          value={tier.name}
                          onChange={(e) => updateTier(idx, { name: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                          Fit Style Label
                        </label>
                        <input
                          type="text"
                          value={tier.fitStyle}
                          onChange={(e) => updateTier(idx, { fitStyle: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                          Unit Price (₹)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={priceInputs[tier.productId] ?? String(tier.unitPrice)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
                            setPriceInputs((prev) => ({ ...prev, [tier.productId]: digits }));
                            if (digits !== '') {
                              updateTier(idx, { unitPrice: Number(digits) });
                            }
                          }}
                          onBlur={() => {
                            const raw = priceInputs[tier.productId];
                            const resolved =
                              raw === undefined || raw === ''
                                ? 0
                                : Math.max(0, Math.min(999999, Number(raw)));
                            setPriceInputs((prev) => ({ ...prev, [tier.productId]: String(resolved) }));
                            updateTier(idx, { unitPrice: resolved });
                          }}
                          placeholder="e.g. 790 or 0"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-slate-400"
                        />
                      </div>

                      <div className="md:col-span-1">
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                          GSM
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={gsmInputs[tier.productId] ?? String(tier.gsm)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                            setGsmInputs((prev) => ({ ...prev, [tier.productId]: digits }));
                            if (digits !== '') {
                              updateTier(idx, { gsm: Number(digits) });
                            }
                          }}
                          onBlur={() => {
                            const raw = gsmInputs[tier.productId];
                            const resolved =
                              raw === undefined || raw === ''
                                ? 200
                                : Math.max(120, Math.min(450, Number(raw)));
                            setGsmInputs((prev) => ({ ...prev, [tier.productId]: String(resolved) }));
                            updateTier(idx, { gsm: resolved });
                          }}
                          placeholder="240"
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 tabular-nums focus:outline-none focus:border-slate-400"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                          Department
                        </label>
                        <select
                          value={tier.department}
                          onChange={(e) =>
                            updateTier(idx, {
                              department: e.target.value === 'KIDS' ? 'KIDS' : 'MEN',
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                        >
                          <option value="MEN">MEN / UNISEX</option>
                          <option value="KIDS">KIDS</option>
                        </select>
                      </div>

                      <div className="md:col-span-5">
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                          Allowed Sizes (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={tier.allowedSizes.join(', ')}
                          onChange={(e) =>
                            updateTier(idx, {
                              allowedSizes: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          placeholder="XS, S, M, L, XL, XXL"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                        />
                      </div>

                      <div className="md:col-span-7">
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                          Description
                        </label>
                        <input
                          type="text"
                          value={tier.description}
                          onChange={(e) => updateTier(idx, { description: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 2: Blank T-Shirt Colors & Swatches */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Blank T-Shirt Colors
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize garment colors and hex swatches shown on the storefront live T-shirt preview.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {draftConfig.colors.map((color, idx) => (
                  <div
                    key={`${color.name}-${idx}`}
                    className={`flex items-center gap-3 p-3 rounded-xl border ${
                      color.enabled
                        ? 'border-slate-200 bg-slate-50/70'
                        : 'border-slate-200 bg-slate-100 opacity-70'
                    }`}
                  >
                    <input
                      type="color"
                      value={sanitizeClientHex(color.hex)}
                      onChange={(e) =>
                        updateColor(idx, {
                          hex: e.target.value.toUpperCase(),
                          teeFill: e.target.value.toUpperCase(),
                        })
                      }
                      aria-label={`Pick hex color for ${color.name}`}
                      className="w-10 h-10 rounded-lg border border-slate-300 bg-white p-0.5 cursor-pointer shrink-0"
                    />

                    <div className="flex-1 min-w-0 grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={color.name}
                        onChange={(e) => updateColor(idx, { name: e.target.value })}
                        placeholder="Color Name"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-900"
                      />
                      <input
                        type="text"
                        value={color.hex}
                        onChange={(e) =>
                          updateColor(idx, {
                            hex: e.target.value.toUpperCase(),
                            teeFill: sanitizeClientHex(e.target.value),
                          })
                        }
                        placeholder="#111115"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-700"
                      />
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={color.enabled}
                        onChange={(e) => updateColor(idx, { enabled: e.target.checked })}
                        className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                      />
                      <span>On</span>
                    </label>

                    {draftConfig.colors.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColor(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
                        title="Remove color"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Color Row */}
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2.5">
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                  className="w-9 h-9 rounded-lg border border-slate-300 bg-white p-0.5 cursor-pointer"
                  title="Pick new blank color"
                />
                <input
                  type="text"
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  placeholder="New color name (e.g. Cyber Olive)"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                />
                <input
                  type="text"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                  className="w-24 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-700"
                />
                <button
                  type="button"
                  onClick={addBlankColor}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Color</span>
                </button>
              </div>
            </div>

            {/* Section 3: Print Placements */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Print Placements</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Placement choices available inside the customer PNG studio.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {draftConfig.placements.map((place, idx) => (
                  <div
                    key={`${place}-${idx}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800"
                  >
                    <span>{place}</span>
                    {draftConfig.placements.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePlacement(idx)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        title={`Remove ${place}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 max-w-md">
                <input
                  type="text"
                  value={newPlacementText}
                  onChange={(e) => setNewPlacementText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addPlacement();
                    }
                  }}
                  placeholder="Add placement (e.g. Right Sleeve)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={addPlacement}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Section 4: Design Print Sizes & Pricing (A4, A3, A2, etc.) */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Design Print Sizes & Pricing (A4 / A3 / A2)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    When a customer selects a design print size, its price is added to the blank T-shirt price and scales the artwork on the live preview.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addPrintSize}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer self-start"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Design Size</span>
                </button>
              </div>

              <div className="space-y-3">
                {draftConfig.printSizes.map((ps, idx) => (
                  <div
                    key={ps.id}
                    className={`rounded-xl border p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end ${
                      ps.enabled ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200 bg-slate-100 opacity-70'
                    }`}
                  >
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                        Design Size Name
                      </label>
                      <input
                        type="text"
                        value={ps.name}
                        onChange={(e) => updatePrintSize(idx, { name: e.target.value })}
                        placeholder="A3"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                        Print Dimensions
                      </label>
                      <input
                        type="text"
                        value={ps.dimensions}
                        onChange={(e) => updatePrintSize(idx, { dimensions: e.target.value })}
                        placeholder="11.7 × 16.5 in"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                        Size Price (₹)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={printSizePriceInputs[ps.id] ?? String(ps.price)}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
                          setPrintSizePriceInputs((prev) => ({ ...prev, [ps.id]: digits }));
                          if (digits !== '') {
                            updatePrintSize(idx, { price: Number(digits) });
                          }
                        }}
                        onBlur={() => {
                          const raw = printSizePriceInputs[ps.id];
                          const resolved =
                            raw === undefined || raw === ''
                              ? 0
                              : Math.max(0, Math.min(999999, Number(raw)));
                          setPrintSizePriceInputs((prev) => ({ ...prev, [ps.id]: String(resolved) }));
                          updatePrintSize(idx, { price: resolved });
                        }}
                        placeholder="e.g. 400 or 0"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-slate-400"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                        Tee Preview Scale ({Math.round(ps.previewScale * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={45}
                        max={110}
                        value={Math.round(ps.previewScale * 100)}
                        onChange={(e) =>
                          updatePrintSize(idx, { previewScale: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-red-600 cursor-pointer my-2"
                      />
                    </div>

                    <div className="md:col-span-2 flex items-center justify-between gap-2 pb-1.5">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ps.enabled}
                          onChange={(e) => updatePrintSize(idx, { enabled: e.target.checked })}
                          className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                        />
                        <span>Active</span>
                      </label>

                      {draftConfig.printSizes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePrintSize(idx)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                          title="Remove design print size"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Save Bar */}
            <div className="sticky bottom-4 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                {hasUnsavedConfigChanges
                  ? 'You have unsaved changes to blank pricing, design sizes, colors, or showcase visibility.'
                  : 'All pricing, design sizes & color changes are synced with the live storefront.'}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!hasUnsavedConfigChanges || isSavingConfig}
                  onClick={() => {
                    if (savedConfig) {
                      setDraftConfig(JSON.parse(JSON.stringify(savedConfig)));
                      const resetPrices: Record<string, string> = {};
                      const resetGsms: Record<string, string> = {};
                      const resetSizePrices: Record<string, string> = {};
                      for (const t of savedConfig.tiers) {
                        resetPrices[t.productId] = String(t.unitPrice);
                        resetGsms[t.productId] = String(t.gsm);
                      }
                      for (const ps of savedConfig.printSizes) {
                        resetSizePrices[ps.id] = String(ps.price);
                      }
                      setPriceInputs(resetPrices);
                      setGsmInputs(resetGsms);
                      setPrintSizePriceInputs(resetSizePrices);
                    }
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                >
                  Discard Changes
                </button>
                <button
                  type="button"
                  disabled={isSavingConfig}
                  onClick={() => void handleSaveConfig()}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  {isSavingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Pricing & Colors</span>
                </button>
              </div>
            </div>
          </div>
        )
      )}

      {/* Inspect Full-Res PNG Modal */}
      {inspectedSub && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectedSub(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">{inspectedSub.title}</h3>
                <p className="text-xs text-slate-500">
                  {inspectedSub.customerDisplayName}
                  {inspectedSub.fitStyle ? ` · ${inspectedSub.fitStyle}` : ''}
                  {inspectedSub.color ? ` · ${inspectedSub.color}` : ''}
                  {inspectedSub.placement ? ` · ${inspectedSub.placement}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSub(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className={`h-96 ${CHECKERBOARD_STYLE_CLASS} flex items-center justify-center p-6`}>
              <img
                src={inspectedSub.designUrl}
                alt={inspectedSub.title}
                className="max-h-full max-w-full object-contain drop-shadow-md"
              />
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <div className="text-xs font-mono text-slate-500">
                {inspectedSub.filename || 'custom-design.png'}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={inspectedSub.designUrl}
                  download={inspectedSub.filename || `${inspectedSub.id}.png`}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Curate New PNG Modal */}
      {isUploadModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsUploadModalOpen(false)}
        >
          <form
            onSubmit={handlePublishCuratedGallery}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-red-600" />
                <h3 className="text-sm font-bold text-slate-900">Add Curated PNG to Customer Gallery</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div
                onClick={() => curatedFileInputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-4 cursor-pointer flex items-center gap-4 transition ${
                  curatedUpload
                    ? 'border-emerald-400 bg-emerald-50/40'
                    : 'border-slate-300 bg-slate-50 hover:border-slate-400'
                }`}
              >
                <input
                  ref={curatedFileInputRef}
                  type="file"
                  accept="image/png,.png"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleCuratedPngUpload(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <div className={`w-16 h-16 rounded-xl border border-slate-200 ${CHECKERBOARD_STYLE_CLASS} flex items-center justify-center shrink-0 overflow-hidden`}>
                  {isUploadingPng ? (
                    <Loader2 className="w-5 h-5 animate-spin text-slate-700" />
                  ) : curatedUpload ? (
                    <img src={curatedUpload.previewUrl} alt="PNG preview" className="w-full h-full object-contain p-1" />
                  ) : (
                    <Upload className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {curatedUpload ? curatedUpload.filename : 'Select transparent .png artwork'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Validated lossless PNG up to 15 MB
                  </div>
                </div>
              </div>

              {uploadError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {uploadError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Design Title
                  </label>
                  <input
                    type="text"
                    required
                    value={curatedForm.title}
                    onChange={(e) => setCuratedForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Neon Oni Samurai Back Print"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Creator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={curatedForm.customerDisplayName}
                    onChange={(e) =>
                      setCuratedForm((f) => ({ ...f, customerDisplayName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Showcase Visibility
                  </label>
                  <select
                    value={curatedForm.status}
                    onChange={(e) =>
                      setCuratedForm((f) => ({
                        ...f,
                        status: e.target.value === 'FEATURED' ? 'FEATURED' : 'APPROVED',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white"
                  >
                    <option value="APPROVED">Approved Showcase</option>
                    <option value="FEATURED">Featured Showcase</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Blank Tee Color
                  </label>
                  <select
                    value={curatedForm.color}
                    onChange={(e) => setCuratedForm((f) => ({ ...f, color: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white"
                  >
                    {(draftConfig?.colors || []).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                    Print Placement
                  </label>
                  <select
                    value={curatedForm.placement}
                    onChange={(e) => setCuratedForm((f) => ({ ...f, placement: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white"
                  >
                    {(draftConfig?.placements || []).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingCurated || isUploadingPng || !curatedUpload}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
              >
                {isSubmittingCurated ? 'Publishing...' : 'Publish to Gallery'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
