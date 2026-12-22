import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const tempRuntimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toriwear-custom-png-test-'));
process.env.TORI_RUNTIME_DATA_DIR = tempRuntimeDir;

test.after(() => {
  try {
    fs.rmSync(tempRuntimeDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup errors
  }
});

test('Custom PNG validation accepts true RGBA PNGs with transparency and rejects non-PNG payloads', async () => {
  const { validateAndPrepareCustomPngUpload, CustomPngValidationError } = await import(
    '../server/services/customPrintConfig'
  );

  // Create an authentic RGBA transparent PNG (128x128) via Sharp
  const pngBuffer = await sharp({
    create: {
      width: 128,
      height: 128,
      channels: 4,
      background: { r: 220, g: 38, b: 38, alpha: 0.75 },
    },
  })
    .png()
    .toBuffer();

  const validResult = await validateAndPrepareCustomPngUpload(
    `data:image/png;base64,${pngBuffer.toString('base64')}`,
    '../my custom/oni-mask artwork!!.png'
  );

  assert.equal(validResult.width, 128);
  assert.equal(validResult.height, 128);
  assert.equal(validResult.hasAlpha, true);
  assert.equal(validResult.filename, 'oni-mask_artwork.png');
  assert.ok(validResult.filename.endsWith('.png'));
  assert.ok(validResult.buffer.length > 32);

  // Reject JPEG disguised as data:image/jpeg
  const jpgBuffer = await sharp({
    create: {
      width: 128,
      height: 128,
      channels: 3,
      background: { r: 10, g: 10, b: 12 },
    },
  })
    .jpeg()
    .toBuffer();

  await assert.rejects(
    () =>
      validateAndPrepareCustomPngUpload(
        `data:image/jpeg;base64,${jpgBuffer.toString('base64')}`,
        'photo.jpg'
      ),
    (err: unknown) => err instanceof CustomPngValidationError
  );

  // Reject JPEG bytes spoofed with image/png mime header
  await assert.rejects(
    () =>
      validateAndPrepareCustomPngUpload(
        `data:image/png;base64,${jpgBuffer.toString('base64')}`,
        'spoofed.png'
      ),
    (err: unknown) => err instanceof CustomPngValidationError
  );

  // Reject undersized PNG below 64x64 minimum
  const tinyPngBuffer = await sharp({
    create: {
      width: 24,
      height: 24,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

  await assert.rejects(
    () =>
      validateAndPrepareCustomPngUpload(
        `data:image/png;base64,${tinyPngBuffer.toString('base64')}`,
        'tiny.png'
      ),
    (err: unknown) => err instanceof CustomPngValidationError
  );
});

test('Custom PNG Print Order: enforces server tier pricing, flags SPECIAL_CUSTOM_MODIFICATION, and cancels cleanly', async () => {
  const { orderService } = await import('../server/services/orderService');
  const { mediaCleanupService } = await import('../server/services/storage/mediaCleanupService');

  const customUrl = '/generated-assets/custom-designs/oni-drop-1700000000-ab12cd34.png';

  const quoteRes = await orderService.calculateQuote({
    items: [
      {
        productId: 'custom-tee-oversized-240',
        size: 'XL',
        color: 'Void Black',
        quantity: 2,
        isCustomDesign: true,
        customDesignUrl: customUrl,
        customDesignFilename: 'oni-drop.png',
        customPlacement: 'Back Oversized',
        customNotes: 'Center 3 inches below collar seam',
      },
    ],
  });

  assert.equal(quoteRes.success, true);
  assert.ok(quoteRes.quote);
  assert.equal(quoteRes.quote!.subtotal, 1499 * 2);
  assert.equal(quoteRes.quote!.items[0].unitPrice, 1499);
  assert.equal(quoteRes.quote!.items[0].inStock, true);

  const createRes = await orderService.createOrder(
    {
      customerId: 'cust-custom-test',
      customerName: 'Kaito Test',
      customerEmail: 'kaito-custom@toriwear.com',
      customerPhone: '9876543211',
      paymentMethod: 'COD',
      shippingAddress: {
        fullName: 'Kaito Test',
        phone: '9876543211',
        email: 'kaito-custom@toriwear.com',
        addressLine1: '42 Shibuya Block',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
      },
      items: [
        {
          productId: 'custom-tee-oversized-240',
          size: 'XL',
          color: 'Void Black',
          quantity: 1,
          ...({ unitPrice: 1 } as Record<string, unknown>),
          isCustomDesign: true,
          customDesignUrl: customUrl,
          customDesignFilename: 'oni-drop.png',
          customPlacement: 'Back Oversized',
          customFitStyle: 'Oversized 240 GSM',
          customNotes: 'Print crisp white ink layer underneath',
        },
      ],
    },
    '127.0.0.1'
  );

  assert.equal(createRes.success, true);
  assert.ok(createRes.order);
  const created = createRes.order!;
  assert.equal(created.subtotal, 1499);
  assert.equal(created.isCustomOrder, true);
  assert.equal(created.orderType, 'SPECIAL_CUSTOM_MODIFICATION');
  assert.equal(created.items.length, 1);
  assert.equal(created.items[0].isCustomDesign, true);
  assert.equal(created.items[0].customDesignUrl, customUrl);
  assert.equal(created.items[0].customPlacement, 'Back Oversized');
  assert.equal(created.items[0].customFitStyle, 'Oversized 240 GSM');
  assert.equal(created.items[0].customNotes, 'Print crisp white ink layer underneath');
  assert.ok(created.timeline[0]?.description?.includes('SPECIAL ORDER · CUSTOM PNG PRINT MODIFICATION'));

  // Verify customDesignUrl is protected from orphan media deletion
  const { getStorageAdapter } = await import('../server/services/storage/storageAdapter');
  const referencedKeys = await mediaCleanupService.collectActiveReferencedStorageKeys(getStorageAdapter());
  assert.ok(
    referencedKeys.has('custom-designs/oni-drop-1700000000-ab12cd34.png'),
    'Committed custom PNG design URL on order must be tracked as an active reference'
  );

  // Cancelling a custom print order succeeds cleanly without touching catalog inventory
  const cancelRes = await orderService.cancelOrder(
    created.id,
    'Uploading updated higher-DPI PNG instead',
    { id: 'cust-custom-test', name: 'Kaito Test', role: 'CUSTOMER' }
  );
  assert.equal(cancelRes.success, true);
  assert.equal(cancelRes.order?.fulfillmentStatus, 'CANCELLED');
});

test('Admin Custom Print Studio overrides server pricing, adds blank colors, and moderates customer PNG gallery submissions', async () => {
  const { cmsRepository } = await import('../server/repositories/cmsRepository');
  const { orderRepository } = await import('../server/repositories/orderRepository');
  const { orderService } = await import('../server/services/orderService');
  const {
    DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG,
    normalizeCustomPrintStudioConfig,
    buildMergedCustomDesignSubmissions,
  } = await import('../server/services/customPrintConfig');

  const updatedTiers = DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.tiers.map((t) => {
    if (t.productId === 'custom-tee-oversized-240') return { ...t, unitPrice: 790 };
    if (t.productId === 'custom-tee-regular-200') return { ...t, unitPrice: 0 };
    return t;
  });
  const updatedColors = [
    ...DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.colors,
    { name: 'Cyber Teal', hex: '#0F766E', enabled: true },
  ];

  const studioConfig = normalizeCustomPrintStudioConfig({
    ...DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG,
    tiers: updatedTiers,
    colors: updatedColors,
    showcaseEnabled: true,
    gallerySubmissions: [
      {
        id: 'gal-curated-1',
        designUrl: '/generated-assets/custom-designs/curated-mecha.png',
        filename: 'curated-mecha.png',
        title: 'Mecha Lotus Showcase',
        customerDisplayName: 'TORI Studio',
        fitStyle: 'Oversized 240 GSM',
        color: 'Cyber Teal',
        placement: 'Front Oversized',
        status: 'FEATURED',
        curatedByAdmin: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
  });

  await cmsRepository.updateStoreSettings({ customPrintStudio: studioConfig }, 'ADMIN-TEST');

  const quoteRes = await orderService.calculateQuote({
    items: [
      {
        productId: 'custom-tee-oversized-240',
        size: 'L',
        color: 'Cyber Teal',
        quantity: 1,
        isCustomDesign: true,
        customDesignUrl: '/generated-assets/custom-designs/oni-drop-1700000000-ab12cd34.png',
        customPlacement: 'Front Oversized',
      },
      {
        productId: 'custom-tee-regular-200',
        size: 'M',
        color: 'Cyber Teal',
        quantity: 1,
        isCustomDesign: true,
        customDesignUrl: '/generated-assets/custom-designs/oni-drop-1700000000-ab12cd34.png',
        customPlacement: 'Front Oversized',
      },
    ],
  });

  assert.equal(quoteRes.success, true);
  assert.ok(quoteRes.quote);
  assert.equal(quoteRes.quote!.items[0].unitPrice, 790);
  assert.equal(quoteRes.quote!.items[0].color, 'Cyber Teal');
  assert.equal(quoteRes.quote!.items[1].unitPrice, 0);
  assert.equal(quoteRes.quote!.subtotal, 790);

  // Verify buildMergedCustomDesignSubmissions pulls order-based submissions alongside curated gallery items
  const allOrders = await orderRepository.getAll();
  const mergedBeforeModeration = buildMergedCustomDesignSubmissions(studioConfig, allOrders);
  const orderSubmission = mergedBeforeModeration.find((s) =>
    s.designUrl.includes('oni-drop-1700000000-ab12cd34.png')
  );
  assert.ok(orderSubmission, 'Order custom PNG submission must appear automatically in merged gallery');
  assert.equal(orderSubmission!.status, 'PENDING_REVIEW');
  assert.ok(
    mergedBeforeModeration.some((s) => s.id === 'gal-curated-1' && s.status === 'FEATURED'),
    'Standalone curated gallery item must be preserved'
  );

  // Moderate order submission to APPROVED
  const moderatedStudio = normalizeCustomPrintStudioConfig({
    ...studioConfig,
    gallerySubmissions: [
      ...studioConfig.gallerySubmissions,
      {
        ...orderSubmission!,
        status: 'APPROVED',
        title: 'Kaito Oni Back Graphic',
        updatedAt: new Date().toISOString(),
      },
    ],
  });
  const mergedAfterModeration = buildMergedCustomDesignSubmissions(moderatedStudio, allOrders);
  const approvedOrderSub = mergedAfterModeration.find((s) => s.id === orderSubmission!.id);
  assert.equal(approvedOrderSub?.status, 'APPROVED');
  assert.equal(approvedOrderSub?.title, 'Kaito Oni Back Graphic');
});

test('Design Print Sizes (A2/A3/A4) adjust price dynamically server-side and persist on orders', async () => {
  const { cmsRepository } = await import('../server/repositories/cmsRepository');
  const { orderService } = await import('../server/services/orderService');
  const {
    DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG,
    normalizeCustomPrintStudioConfig,
  } = await import('../server/services/customPrintConfig');

  const studioConfig = normalizeCustomPrintStudioConfig({
    ...DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG,
    tiers: DEFAULT_CUSTOM_PRINT_STUDIO_CONFIG.tiers.map((t) =>
      t.productId === 'custom-tee-oversized-240' ? { ...t, unitPrice: 1499 } : t
    ),
    printSizes: [
      { id: 'a4', name: 'A4', dimensions: '8.3 × 11.7 in', price: 200, previewScale: 0.65, enabled: true },
      { id: 'a3', name: 'A3', dimensions: '11.7 × 16.5 in', price: 400, previewScale: 0.85, enabled: true },
      { id: 'a2', name: 'A2', dimensions: '16.5 × 23.4 in', price: 500, previewScale: 1.0, enabled: true },
    ],
  });

  await cmsRepository.updateStoreSettings({ customPrintStudio: studioConfig }, 'ADMIN-SIZE-TEST');

  const quoteRes = await orderService.calculateQuote({
    items: [
      {
        productId: 'custom-tee-oversized-240',
        size: 'L',
        color: 'Void Black',
        quantity: 1,
        isCustomDesign: true,
        customDesignUrl: '/generated-assets/custom-designs/oni-drop-1700000000-ab12cd34.png',
        customPlacement: 'Front Oversized',
        customPrintSize: 'A4',
      },
      {
        productId: 'custom-tee-oversized-240',
        size: 'L',
        color: 'Void Black',
        quantity: 1,
        isCustomDesign: true,
        customDesignUrl: '/generated-assets/custom-designs/oni-drop-1700000000-ab12cd34.png',
        customPlacement: 'Front Oversized',
        customPrintSize: 'A3',
      },
      {
        productId: 'custom-tee-oversized-240',
        size: 'XL',
        color: 'Void Black',
        quantity: 1,
        isCustomDesign: true,
        customDesignUrl: '/generated-assets/custom-designs/oni-drop-1700000000-ab12cd34.png',
        customPlacement: 'Back Oversized',
        customPrintSize: 'A2',
      },
    ],
  });

  assert.equal(quoteRes.success, true);
  assert.ok(quoteRes.quote);
  assert.equal(quoteRes.quote!.items[0].unitPrice, 1499 + 200);
  assert.equal(quoteRes.quote!.items[1].unitPrice, 1499 + 400);
  assert.equal(quoteRes.quote!.items[2].unitPrice, 1499 + 500);
  assert.equal(quoteRes.quote!.items[2].customPrintSize, 'A2 (16.5 × 23.4 in)');
  assert.equal(quoteRes.quote!.subtotal, 1699 + 1899 + 1999);

  // Create order selecting A2 size and verify saved item & server price override
  const createRes = await orderService.createOrder(
    {
      customerId: 'cust-size-test',
      customerName: 'Ren SizeTest',
      customerEmail: 'ren-size@toriwear.com',
      customerPhone: '9876543219',
      paymentMethod: 'COD',
      shippingAddress: {
        fullName: 'Ren SizeTest',
        phone: '9876543219',
        email: 'ren-size@toriwear.com',
        addressLine1: '10 Harajuku St',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
      },
      items: [
        {
          productId: 'custom-tee-oversized-240',
          size: 'L',
          color: 'Void Black',
          quantity: 1,
          ...({ unitPrice: 1 } as Record<string, unknown>),
          isCustomDesign: true,
          customDesignUrl: '/generated-assets/custom-designs/oni-drop-1700000000-ab12cd34.png',
          customDesignFilename: 'mecha-a2.png',
          customPlacement: 'Back Oversized',
          customPrintSize: 'A2 (16.5 × 23.4 in)',
        },
      ],
    },
    '127.0.0.1'
  );

  assert.equal(createRes.success, true);
  assert.equal(createRes.order?.subtotal, 1999);
  assert.equal(createRes.order?.items[0].customPrintSize, 'A2 (16.5 × 23.4 in)');
});
