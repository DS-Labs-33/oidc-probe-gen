import React, { useEffect, useState } from 'react';
import { useProductWizard } from '../ProductWizardContext';
import { FormSection, FormField, FormGrid, FormActions } from '../../../../../components/forms';
import { slugify } from '@dclub/utils';
import { useServices } from '../../../../../hooks/use-services';
import type { Category } from '@dclub/types';
import { LoadingBlock } from '../../../../../components/ui/Spinner';

export function BasicInfoStep() {
  const { formData, updateFormData, nextStep, isEditing } = useProductWizard();
  const { categoryService } = useServices();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryError, setCategoryError] = useState('');

  useEffect(() => {
    categoryService.listCategories()
      .then((data) => setCategories(data || []))
      .catch(console.error);
  }, [categoryService]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    const updates: any = { [name]: value };
    if (name === 'name' && !isEditing) {
      updates.slug = slugify(value, 200);
    } else if (name === 'slug') {
      updates.slug = slugify(value, 200);
    }
    updateFormData(updates);
  };

  const handleCategoryToggle = (categoryId: string) => {
    setCategoryError('');
    const currentCatIds = formData.categoryIds || [];
    const isSelected = currentCatIds.includes(categoryId);

    if (isSelected) {
      // Unselect category
      const nextCatIds = currentCatIds.filter((id) => id !== categoryId);
      // Remove all subcategories belonging to this category
      const cat = categories.find((c) => c.id === categoryId);
      const subIdsToRemove = new Set((cat?.subcategories || []).map((s) => s.id));
      const nextSubIds = (formData.subcategoryIds || []).filter((id) => !subIdsToRemove.has(id));

      updateFormData({
        categoryIds: nextCatIds,
        subcategoryIds: nextSubIds,
        categoryId: nextCatIds[0] || '',
        subcategoryId: nextSubIds[0] || '',
      });
    } else {
      // Select category
      const nextCatIds = [...currentCatIds, categoryId];
      updateFormData({
        categoryIds: nextCatIds,
        categoryId: nextCatIds[0] || '',
      });
    }
  };

  const handleSubcategoryToggle = (subcategoryId: string, parentCategoryId: string) => {
    const currentSubIds = formData.subcategoryIds || [];
    const isSelected = currentSubIds.includes(subcategoryId);

    // Ensure parent category is selected
    const currentCatIds = formData.categoryIds || [];
    let nextCatIds = currentCatIds;
    if (!currentCatIds.includes(parentCategoryId)) {
      nextCatIds = [...currentCatIds, parentCategoryId];
    }

    const nextSubIds = isSelected
      ? currentSubIds.filter((id) => id !== subcategoryId)
      : [...currentSubIds, subcategoryId];

    updateFormData({
      categoryIds: nextCatIds,
      subcategoryIds: nextSubIds,
      categoryId: nextCatIds[0] || '',
      subcategoryId: nextSubIds[0] || '',
    });
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.categoryIds || formData.categoryIds.length === 0) {
      setCategoryError('Please select at least one category.');
      return;
    }
    nextStep();
  };

  return (
    <form onSubmit={handleNext}>
      <FormSection title="Basic Info" description="Define the product identity, multi-category taxonomy, and base details.">
        <FormGrid>
          <FormField label="Product Name" required>
            <input 
              required 
              type="text" 
              name="name" 
              className="form-input" 
              value={formData.name} 
              onChange={handleChange} 
            />
          </FormField>
          
          <FormField label="Slug (Product URL key)" required hint="Auto-generated from name or custom">
            <input 
              required 
              type="text" 
              name="slug" 
              className="form-input" 
              value={formData.slug} 
              onChange={handleChange} 
            />
          </FormField>

          <FormGrid columns={2}>
            <FormField label="Base SKU" required>
              <input 
                required 
                type="text" 
                name="sku" 
                className="form-input" 
                value={formData.sku} 
                onChange={handleChange} 
              />
            </FormField>
            
            <FormField label="Brand" required>
              <input 
                required 
                type="text" 
                name="brand" 
                className="form-input" 
                placeholder="e.g. Dclub" 
                value={formData.brand} 
                onChange={handleChange} 
              />
            </FormField>
          </FormGrid>

          {/* Hierarchical Multi-Category & Subcategory Selection */}
          <div style={{ marginTop: '0.5rem', marginBottom: '0.5rem' }}>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.5rem' }}>
              Categories & Subcategories <span style={{ color: 'var(--danger, #ef4444)' }}>*</span>
            </label>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted, #888)', marginBottom: '0.75rem' }}>
              Select one or more categories and their corresponding subcategories. Subcategories are strictly validated against their parent categories.
            </p>

            {categoryError && (
              <div style={{ color: 'var(--danger, #ef4444)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                {categoryError}
              </div>
            )}

            {categories.length === 0 ? (
              <LoadingBlock text="Loading categories and subcategories..." size="md" minHeight="120px" />
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1rem',
                backgroundColor: 'var(--surface-sunken, #f8fafc)',
                border: '1px solid var(--border, #e2e8f0)',
                borderRadius: '0.5rem',
                padding: '1rem',
              }}>
                {categories.map((cat) => {
                const isCatSelected = (formData.categoryIds || []).includes(cat.id);
                const subcategories = cat.subcategories || [];

                return (
                  <div
                    key={cat.id}
                    style={{
                      backgroundColor: isCatSelected ? 'var(--surface, #ffffff)' : 'transparent',
                      border: isCatSelected ? '1px solid var(--primary, #e11d48)' : '1px solid var(--border, #e2e8f0)',
                      borderRadius: '0.375rem',
                      padding: '0.75rem',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {/* Category Checkbox */}
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                      <input
                        type="checkbox"
                        checked={isCatSelected}
                        onChange={() => handleCategoryToggle(cat.id)}
                        style={{ width: '16px', height: '16px', accentColor: 'var(--primary, #e11d48)' }}
                      />
                      <span>{cat.name}</span>
                    </label>

                    {/* Subcategories */}
                    {subcategories.length > 0 && (
                      <div style={{
                        marginTop: '0.5rem',
                        paddingLeft: '1.5rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.35rem',
                      }}>
                        {subcategories.map((sub) => {
                          const isSubSelected = (formData.subcategoryIds || []).includes(sub.id);
                          return (
                            <label
                              key={sub.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                cursor: 'pointer',
                                fontSize: '0.825rem',
                                color: isCatSelected ? 'var(--text, #1e293b)' : 'var(--text-muted, #94a3b8)',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isSubSelected}
                                disabled={!isCatSelected}
                                onChange={() => handleSubcategoryToggle(sub.id, cat.id)}
                                style={{ width: '14px', height: '14px', accentColor: 'var(--primary, #e11d48)' }}
                              />
                              <span>{sub.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            )}
          </div>

          <FormField label="Short Description" required>
            <textarea 
              required 
              name="shortDescription" 
              className="form-input" 
              rows={2} 
              value={formData.shortDescription} 
              onChange={handleChange} 
            />
          </FormField>
        </FormGrid>
      </FormSection>

      <FormActions>
        <span /> 
        <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 2rem' }}>
          Next Step
        </button>
      </FormActions>
    </form>
  );
}
