'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDialog } from '../../../../components/ui/DialogContext';
import { useFormSafety } from '../../../../components/ui/FormSafetyContext';
import { useServices } from '../../../../hooks/use-services';
import { ProductWizardProvider, useProductWizard } from './ProductWizardContext';
import { BasicInfoStep } from './steps/BasicInfoStep';
import { PricingStep } from './steps/PricingStep';
import { DetailsStep } from './steps/DetailsStep';
import { VariantsStep } from './steps/VariantsStep';
import { MediaStep } from './steps/MediaStep';
import { StatusStep } from './steps/StatusStep';
import { slugify } from '@dclub/utils';

const steps = ['Basic Info', 'Pricing', 'Details', 'Variants', 'Media', 'Status'];

function ProductWizardContent({ initialData }: { initialData?: any }) {
  const router = useRouter();
  const dialog = useDialog();
  const { productService } = useServices();
  const { 
    formData, updateFormData, currentStep, setStep, isSaving, setIsSaving, 
    colorMediaItems, promotionalBanners 
  } = useProductWizard();

  const [mounted, setMounted] = useState(false);
  const { setIsDirty, checkUnsavedChanges, registerActiveForm, unregisterActiveForm } = useFormSafety();

  const saveRef = React.useRef<any>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const initialFormDataRef = React.useRef(formData);
  const initialColorMediaRef = React.useRef(colorMediaItems);
  const initialBannersRef = React.useRef(promotionalBanners);

  useEffect(() => {
    if (mounted) {
      const formChanged = JSON.stringify(formData) !== JSON.stringify(initialFormDataRef.current);
      const mediaChanged =
        Object.keys(colorMediaItems).some((color) =>
          (colorMediaItems[color] || []).some((m) => !m.isExisting || m.file)
        ) ||
        JSON.stringify(
          Object.fromEntries(
            Object.entries(colorMediaItems).map(([k, arr]) => [k, arr.map((m) => m.url)])
          )
        ) !==
          JSON.stringify(
            Object.fromEntries(
              Object.entries(initialColorMediaRef.current).map(([k, arr]) => [k, arr.map((m) => m.url)])
            )
          );
      const bannersChanged =
        JSON.stringify(promotionalBanners) !== JSON.stringify(initialBannersRef.current);
      setIsDirty(formChanged || mediaChanged || bannersChanged);
    }
  }, [formData, colorMediaItems, promotionalBanners, mounted, setIsDirty]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    let createdProductId: string | null = null;
    const isNewProduct = !initialData?.id;

    try {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (formData.categoryId && !uuidRegex.test(formData.categoryId)) {
        throw new Error('Category ID must be a valid UUID');
      }

      const trimmedName = formData.name.trim();
      if (!trimmedName) throw new Error('Product name cannot be empty');

      const specRecord: Record<string, string> = {};
      formData.specifications.forEach((s: any) => {
        if (s.key && s.key.trim()) specRecord[s.key.trim()] = (s.value || '').trim();
      });

      const cleanVariants = (formData.variants || []).map((v: any, idx: number) => {
        let colorName = v.colorName;
        let colorHex = v.colorHex;
        if (v.colorValue && (!colorName || !colorHex)) {
          const parts = v.colorValue.split('|');
          colorName = parts[0]?.trim();
          colorHex = parts[1]?.trim();
        }
        return {
          id: v.id,
          sku: v.sku,
          colorValue: v.colorValue,
          colorName: colorName || null,
          colorHex: colorHex || null,
          sizeValue: v.sizeValue || null,
          priceOverride: v.priceOverride != null ? Number(v.priceOverride) : undefined,
          sortOrder: v.sortOrder ?? idx,
          media: v.media || [],
          inventory: {
            quantityAvailable: Number(v.inventory?.quantityAvailable) || 0,
          },
        };
      });

      const targetSlug = isNewProduct
        ? (formData.slug?.trim() ? slugify(formData.slug, 200) : slugify(trimmedName, 200))
        : (formData.slug?.trim() ? slugify(formData.slug, 200) : initialData.slug);

      const payload = {
        ...formData,
        name: trimmedName,
        slug: targetSlug,
        categoryIds: formData.categoryIds || (formData.categoryId ? [formData.categoryId] : []),
        subcategoryIds: formData.subcategoryIds || (formData.subcategoryId ? [formData.subcategoryId] : []),
        categoryId: formData.categoryId || formData.categoryIds?.[0] || undefined,
        subcategoryId: formData.subcategoryId || formData.subcategoryIds?.[0] || undefined,
        specifications: specRecord,
        variants: cleanVariants,
      };

      let product;
      if (initialData?.id) {
        product = await productService.updateProduct(initialData.id, payload as any);
      } else {
        product = await productService.createProduct(payload as any);
        createdProductId = product.id;
      }
      console.log('[ProductWizard] Product saved, id:', product.id);

      // Upload color images
      const colorsWithItems = Object.keys(colorMediaItems);
      const uploadErrors: string[] = [];

      if (colorsWithItems.length > 0 && product.id) {
        console.log('[ProductWizard] Colors with items:', colorsWithItems);
        let updatedVariants = [...product.variants];
        let hasColorUpdates = false;

        for (const color of colorsWithItems) {
          const items = colorMediaItems[color] || [];
          let finalColorMediaUrls = [...items.map(m => m.url)];
          
          const newColorItems = items.filter(m => !m.isExisting && m.file);
          for (const item of newColorItems) {
            if (item.file) {
              try {
                console.log('[ProductWizard] Uploading image for color:', color, 'file:', item.file.name, 'size:', item.file.size);
                const urls = await productService.uploadProductImage(product.id, item.file, 'variant', color);
                console.log('[ProductWizard] Upload result:', urls);
                const newUrl = urls?.[0];
                if (newUrl) {
                  const idx = finalColorMediaUrls.indexOf(item.url);
                  if (idx !== -1) finalColorMediaUrls[idx] = newUrl;
                }
              } catch (err: any) {
                uploadErrors.push(`Image for "${color}": ${err.message || 'Upload failed'}`);
              }
            }
          }

          if (items.length > 0) {
             hasColorUpdates = true;
             const mediaArray = finalColorMediaUrls
               .filter(url => !url.startsWith('blob:')) // Never save blob URLs to the database
               .map((url, idx) => {
               const existingVariantsForColor = (initialData?.variants as Array<any> || []).find(v => v.colorValue === color);
               const existingObj = existingVariantsForColor?.media?.find((m: any) => m.url === url);
               if (existingObj) return { ...existingObj, sortOrder: idx, isPrimary: idx === 0 };
               return { id: Date.now().toString() + '-' + idx, url, isPrimary: idx === 0, sortOrder: idx };
             });
             updatedVariants = updatedVariants.map((v: any) => v.colorValue === color ? { ...v, media: mediaArray } : v);
          } else {
             hasColorUpdates = true;
             updatedVariants = updatedVariants.map((v: any) => v.colorValue === color ? { ...v, media: [] } : v);
          }
        }

        if (uploadErrors.length > 0) {
          // Rollback: delete the newly created product from DB
          if (isNewProduct && createdProductId) {
            try { await productService.deleteProduct(createdProductId); } catch (rollbackErr) {
              console.error('Product rollback deletion error:', rollbackErr);
            }
            createdProductId = null;
          }
          throw new Error(`Image upload failed. Product was not saved.\n\n${uploadErrors.join('\n')}`);
        }

        if (hasColorUpdates) {
          await productService.updateProduct(product.id, { variants: updatedVariants });
        }
      }

      // Upload promotional banners
      let finalBanners = [...promotionalBanners];
      let hasBannerUpdates = false;

      for (let i = 0; i < finalBanners.length; i++) {
        const banner = finalBanners[i];
        
        if (banner.desktopFile) {
          try {
            const urls = await productService.uploadProductImage(product.id, banner.desktopFile, 'banner_desktop');
            if (urls && urls[0]) {
              banner.desktopUrl = urls[0];
              hasBannerUpdates = true;
            }
          } catch (err: any) {
            uploadErrors.push(`Banner desktop: ${err.message || 'Upload failed'}`);
          }
        }
        
        if (banner.mobileFile) {
          try {
            const urls = await productService.uploadProductImage(product.id, banner.mobileFile, 'banner_mobile');
            if (urls && urls[0]) {
              banner.mobileUrl = urls[0];
              hasBannerUpdates = true;
            }
          } catch (err: any) {
            uploadErrors.push(`Banner mobile: ${err.message || 'Upload failed'}`);
          }
        }
        
        delete banner.desktopFile;
        delete banner.mobileFile;
      }

      if (uploadErrors.length > 0) {
        if (isNewProduct && createdProductId) {
          try { await productService.deleteProduct(createdProductId); } catch (rollbackErr) {
            console.error('Product rollback deletion error:', rollbackErr);
          }
          createdProductId = null;
        }
        throw new Error(`Banner upload failed. Product was not saved.\n\n${uploadErrors.join('\n')}`);
      }

      if (hasBannerUpdates || finalBanners.length !== (initialData?.promotionalBanners?.length || 0)) {
        await productService.updateProduct(product.id, { promotionalBanners: finalBanners });
      }

      // All steps succeeded
      createdProductId = null;
      setIsDirty(false);
      router.push('/products');
      router.refresh();
      dialog.success({ title: 'Success', message: 'Product saved successfully.' });

    } catch (err: any) {
      dialog.error({ title: 'Failed to Save', message: err.message || 'An unknown error occurred' });
    } finally {
      setIsSaving(false);
    }
  };

  saveRef.current = handleSubmit;

  useEffect(() => {
    registerActiveForm(async () => {
      if (saveRef.current) {
        await saveRef.current({ preventDefault: () => {} } as any);
      }
    });
    return () => unregisterActiveForm();
  }, [registerActiveForm, unregisterActiveForm]);

  if (!mounted) return null;

  return (
    <>
      <div className="page-header" style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <button 
            type="button" 
            className="btn btn-outline" 
            onClick={() => {
              checkUnsavedChanges(() => {
                router.push('/products');
              });
            }}
            style={{ padding: '0', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', border: '1px solid var(--border)' }}
            title="Back to Products"
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </button>
          <h1 className="page-title">{initialData ? `Edit Product: ${initialData.name}` : 'Add New Product'}</h1>
        </div>
        
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button 
            type="button" 
            className="btn btn-outline" 
            disabled={isSaving}
            onClick={() => {
              checkUnsavedChanges(() => {
                router.push('/products');
              });
            }}
          >
            Cancel
          </button>
          <button 
            type="button" 
            className="btn btn-primary" 
            disabled={isSaving}
            onClick={handleSubmit}
          >
            {isSaving ? 'Saving...' : 'Save Product'}
          </button>
        </div>
      </div>
      
      <div className="card" style={{ border: 'none', boxShadow: 'none', position: 'relative', padding: 0, backgroundColor: 'transparent' }}>
        
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '2rem', overflowX: 'auto', padding: '0.375rem', backgroundColor: '#f4f4f5', borderRadius: '0.75rem', border: '1px solid var(--border)' }}>
          {steps.map((step, idx) => (
            <div 
              key={step} 
              onClick={() => setStep(idx + 1)}
              style={{ 
                flex: 1, 
                textAlign: 'center', 
                padding: '0.6rem 1rem', 
                borderRadius: '0.5rem',
                backgroundColor: currentStep === idx + 1 ? '#ffffff' : 'transparent',
                boxShadow: currentStep === idx + 1 ? '0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)' : 'none',
                color: currentStep === idx + 1 ? 'var(--text-main)' : 'var(--text-muted)',
                fontWeight: currentStep === idx + 1 ? 600 : 500,
                fontSize: '0.875rem',
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
            }}>
              {idx + 1}. {step}
            </div>
          ))}
        </div>

        {currentStep === 1 && <BasicInfoStep />}
        {currentStep === 2 && <PricingStep />}
        {currentStep === 3 && <DetailsStep />}
        {currentStep === 4 && <VariantsStep />}
        {currentStep === 5 && <MediaStep />}
        {currentStep === 6 && <StatusStep onSubmit={handleSubmit} />}
      </div>
    </>
  );
}

export function ProductWizard({ initialData }: { initialData?: any }) {
  return (
    <ProductWizardProvider key={initialData?.id || 'new'} initialData={initialData}>
      <ProductWizardContent initialData={initialData} />
    </ProductWizardProvider>
  );
}
