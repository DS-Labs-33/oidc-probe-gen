'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ProductStatus } from '@dclub/types';

export interface ProductFormData {
  name: string;
  slug: string;
  sku: string;
  categoryIds: string[];
  subcategoryIds: string[];
  categoryId: string;
  subcategoryId: string;
  brand: string;
  
  shortDescription: string;
  fullDescription: string;
  productStory: string;
  
  mrp: number;
  sellingPrice: number;
  discountPercentage: number;
  gst: number;
  shippingWeightKg: number | null;
  shippingLengthCm: number | null;
  shippingBreadthCm: number | null;
  shippingHeightCm: number | null;

  status: ProductStatus;
  
  features: Array<{ featureText: string; sortOrder?: number }>;
  specifications: Array<{ key: string; value: string }>;
  variants: Array<any>;
  careInstructions: Array<any>;
}

interface ProductWizardContextType {
  formData: ProductFormData;
  updateFormData: (updates: Partial<ProductFormData>) => void;
  updateNestedField: (field: keyof ProductFormData, index: number, key: string, value: any) => void;
  removeNestedItem: (field: keyof ProductFormData, index: number) => void;
  addNestedItem: (field: keyof ProductFormData, item: any) => void;
  currentStep: number;
  setStep: (step: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  isSaving: boolean;
  setIsSaving: (saving: boolean) => void;
  isEditing: boolean;
  
  // Extra wizard states that shouldn't go to DB directly
  colorMediaItems: Record<string, Array<{ url: string; file?: File; isExisting: boolean }>>;
  setColorMediaItems: React.Dispatch<React.SetStateAction<Record<string, Array<{ url: string; file?: File; isExisting: boolean }>>>>;
  promotionalBanners: Array<any>;
  setPromotionalBanners: React.Dispatch<React.SetStateAction<Array<any>>>;
  generatorColors: string[];
  setGeneratorColors: React.Dispatch<React.SetStateAction<string[]>>;
  generatorSizes: string;
  setGeneratorSizes: (val: string) => void;
  generatorStock: number;
  setGeneratorStock: (val: number) => void;
}

const ProductWizardContext = createContext<ProductWizardContextType | null>(null);

function resolveInitialFormData(initialData?: any): ProductFormData {
  const catIds = (initialData?.categoryIds && initialData.categoryIds.length > 0)
    ? initialData.categoryIds
    : (Array.isArray(initialData?.categories) ? initialData.categories.map((c: any) => c.id) : (initialData?.categoryId ? [initialData.categoryId] : []));

  const subIds = (initialData?.subcategoryIds && initialData.subcategoryIds.length > 0)
    ? initialData.subcategoryIds
    : (Array.isArray(initialData?.subcategories) ? initialData.subcategories.map((s: any) => s.id) : (initialData?.subcategoryId ? [initialData.subcategoryId] : []));

  const specs = (initialData?.specifications && Object.keys(initialData.specifications).length > 0)
    ? Object.entries(initialData.specifications).map(([key, value]) => ({ key, value: String(value) }))
    : (Array.isArray(initialData?.attributes) && initialData.attributes.length > 0
        ? initialData.attributes.map((a: any) => ({ key: a.attributeName || a.attributeCode || '', value: String(a.value || '') }))
        : [{ key: 'Material', value: '' }, { key: 'Color', value: '' }]);

  const vars = Array.isArray(initialData?.variants)
    ? initialData.variants.map((v: any, idx: number) => {
        const colorVal = v.colorValue || (v.colorName && v.colorHex ? `${v.colorName}|${v.colorHex}` : (v.colorName || v.colorHex || ''));
        const parts = colorVal ? colorVal.split('|') : [];
        const colorName = v.colorName || parts[0]?.trim() || '';
        const colorHex = v.colorHex || parts[1]?.trim() || '';
        return {
          id: v.id,
          productId: v.productId,
          sku: v.sku || '',
          colorValue: colorVal,
          colorName,
          colorHex,
          sizeValue: v.sizeValue || '',
          priceOverride: v.priceOverride != null ? Number(v.priceOverride) : (Number(initialData?.sellingPrice) || 0),
          sortOrder: v.sortOrder ?? idx,
          media: v.media || [],
          inventory: {
            quantityAvailable: Number(v.inventory?.quantityAvailable ?? v.inventoryQuantity) || 0,
            stockStatus: v.inventory?.stockStatus || ((Number(v.inventory?.quantityAvailable ?? v.inventoryQuantity) || 0) > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK'),
          },
        };
      })
    : [];

  return {
    name: initialData?.name || '',
    slug: initialData?.slug || '',
    sku: initialData?.sku || '',
    categoryIds: catIds,
    subcategoryIds: subIds,
    categoryId: initialData?.categoryId || catIds[0] || '',
    subcategoryId: initialData?.subcategoryId || subIds[0] || '',
    brand: initialData?.brand || 'Dclub',
    shortDescription: initialData?.shortDescription || '',
    fullDescription: initialData?.fullDescription || '',
    productStory: initialData?.productStory || '',
    mrp: Number(initialData?.mrp) || 0,
    sellingPrice: Number(initialData?.sellingPrice) || 0,
    discountPercentage: Number(initialData?.discountPercentage) || 0,
    gst: Number(initialData?.gst) || 0,
    shippingWeightKg: initialData?.shippingWeightKg != null ? Number(initialData.shippingWeightKg) : null,
    shippingLengthCm: initialData?.shippingLengthCm != null ? Number(initialData.shippingLengthCm) : null,
    shippingBreadthCm: initialData?.shippingBreadthCm != null ? Number(initialData.shippingBreadthCm) : null,
    shippingHeightCm: initialData?.shippingHeightCm != null ? Number(initialData.shippingHeightCm) : null,
    status: (initialData?.status || 'PUBLISHED') as ProductStatus,
    features: Array.isArray(initialData?.features) ? initialData.features : [],
    specifications: specs,
    variants: vars,
    careInstructions: Array.isArray(initialData?.careInstructions) ? initialData.careInstructions : [],
  };
}

function resolveInitialColorMedia(initialData?: any): Record<string, Array<{ url: string; file?: File; isExisting: boolean }>> {
  const variants = (initialData?.variants as Array<any>) || [];
  const init: Record<string, Array<{ url: string; file?: File; isExisting: boolean }>> = {};
  variants.forEach((v) => {
    const colorKey = v.colorValue || (v.colorName && v.colorHex ? `${v.colorName}|${v.colorHex}` : (v.colorName || ''));
    if (colorKey && Array.isArray(v.media) && v.media.length > 0) {
      if (!init[colorKey]) {
        init[colorKey] = [];
      }
      v.media.forEach((m: any) => {
        const url = typeof m === 'string' ? m : m?.url;
        if (url && !init[colorKey].some((item) => item.url === url)) {
          init[colorKey].push({ url, isExisting: true });
        }
      });
    }
  });
  return init;
}

export function ProductWizardProvider({ children, initialData }: { children: React.ReactNode; initialData?: any }) {
  const [currentStep, setCurrentStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState<ProductFormData>(() => resolveInitialFormData(initialData));
  const [colorMediaItems, setColorMediaItems] = useState<Record<string, Array<{ url: string; file?: File; isExisting: boolean }>>>(
    () => resolveInitialColorMedia(initialData)
  );

  const [promotionalBanners, setPromotionalBanners] = useState<Array<any>>(() => {
    const existing = (initialData as any)?.promotionalBanners as Array<any> || [];
    return existing.map((b) => ({
      id: b.id || Math.random().toString(36).substring(7),
      desktopUrl: b.desktopUrl || '',
      mobileUrl: b.mobileUrl || '',
    }));
  });

  // Re-synchronize state whenever initialData changes
  useEffect(() => {
    if (initialData && initialData.id) {
      setFormData(resolveInitialFormData(initialData));
      setColorMediaItems(resolveInitialColorMedia(initialData));
      const existing = (initialData as any)?.promotionalBanners as Array<any> || [];
      setPromotionalBanners(
        existing.map((b) => ({
          id: b.id || Math.random().toString(36).substring(7),
          desktopUrl: b.desktopUrl || '',
          mobileUrl: b.mobileUrl || '',
        }))
      );
    }
  }, [initialData]);

  const [generatorColors, setGeneratorColors] = useState<string[]>([]);
  const [generatorSizes, setGeneratorSizes] = useState('');
  const [generatorStock, setGeneratorStock] = useState(0);

  const updateFormData = React.useCallback((updates: Partial<ProductFormData>) => {
    setFormData(prev => ({ ...prev, ...updates }));
  }, []);

  const updateNestedField = React.useCallback((field: keyof ProductFormData, index: number, key: string, value: any) => {
    setFormData(prev => {
      const arr = [...(prev[field] as Array<any>)];
      
      // Handle nested dot notation for variants.inventory.quantityAvailable
      if (key.includes('.')) {
        const [parent, child] = key.split('.');
        arr[index][parent] = { ...(arr[index][parent] || {}), [child]: value };
      } else {
        arr[index][key] = value;
      }
      return { ...prev, [field]: arr };
    });
  }, []);

  const addNestedItem = React.useCallback((field: keyof ProductFormData, item: any) => {
    setFormData(prev => ({ ...prev, [field]: [...(prev[field] as Array<any>), item] }));
  }, []);

  const removeNestedItem = React.useCallback((field: keyof ProductFormData, index: number) => {
    setFormData(prev => ({ 
      ...prev, 
      [field]: (prev[field] as Array<any>).filter((_, i) => i !== index) 
    }));
  }, []);

  return (
    <ProductWizardContext.Provider value={{
      formData, updateFormData, updateNestedField, addNestedItem, removeNestedItem,
      currentStep, setStep: setCurrentStep, nextStep: () => setCurrentStep(prev => prev + 1), prevStep: () => setCurrentStep(prev => prev - 1),
      isSaving, setIsSaving,
      isEditing: Boolean(initialData?.id),
      colorMediaItems, setColorMediaItems,
      promotionalBanners, setPromotionalBanners,
      generatorColors, setGeneratorColors,
      generatorSizes, setGeneratorSizes,
      generatorStock, setGeneratorStock
    }}>
      {children}
    </ProductWizardContext.Provider>
  );
}

export function useProductWizard() {
  const context = useContext(ProductWizardContext);
  if (!context) {
    throw new Error('useProductWizard must be used within a ProductWizardProvider');
  }
  return context;
}
