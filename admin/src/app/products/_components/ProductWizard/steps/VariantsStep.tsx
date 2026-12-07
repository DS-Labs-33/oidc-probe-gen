import React, { useState } from 'react';
import { useProductWizard } from '../ProductWizardContext';
import { FormSection, FormField, FormGrid, FormActions } from '../../../../../components/forms';
import { ColorInput } from '@dclub/ui';

export function VariantsStep() {
  const { 
    formData, 
    updateFormData, 
    updateNestedField, 
    addNestedItem, 
    removeNestedItem,
    generatorColors, setGeneratorColors,
    generatorSizes, setGeneratorSizes,
    generatorStock, setGeneratorStock,
    nextStep, prevStep 
  } = useProductWizard();

  const [tempColor, setTempColor] = useState('');

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    nextStep();
  };

  const addGeneratorColor = () => {
    if (tempColor && !generatorColors.includes(tempColor)) {
      setGeneratorColors([...generatorColors, tempColor]);
      setTempColor('');
    }
  };

  const removeGeneratorColor = (color: string) => {
    setGeneratorColors(generatorColors.filter(c => c !== color));
  };

  const generateVariants = () => {
    const colors = generatorColors;
    const sizes = generatorSizes.split(',').map(s => s.trim()).filter(Boolean);
    
    if (colors.length === 0 && sizes.length === 0) return;
    
    const combinations: Array<{colorValue: string, sizeValue: string}> = [];
    if (colors.length > 0 && sizes.length > 0) {
      colors.forEach(c => {
        sizes.forEach(s => {
          combinations.push({ colorValue: c, sizeValue: s });
        });
      });
    } else if (colors.length > 0) {
      colors.forEach(c => combinations.push({ colorValue: c, sizeValue: '' }));
    } else if (sizes.length > 0) {
      sizes.forEach(s => combinations.push({ colorValue: '', sizeValue: s }));
    }

    const newVariants = combinations.map((combo, idx) => {
      const colorParts = combo.colorValue ? combo.colorValue.split('|') : [];
      const colorName = colorParts[0]?.trim() || '';
      const colorHex = colorParts[1]?.trim() || '';
      const cleanColor = colorName.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CLR';
      const cleanSize = combo.sizeValue.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'STD';
      const baseSku = formData.sku ? formData.sku.trim() : 'SKU';
      const generatedSku = `${baseSku}-${cleanColor}-${cleanSize}`.replace(/--+/g, '-');

      return {
        sku: generatedSku,
        colorValue: combo.colorValue,
        colorName,
        colorHex,
        sizeValue: combo.sizeValue,
        priceOverride: formData.sellingPrice || 0,
        status: 'PUBLISHED',
        sortOrder: formData.variants.length + idx,
        inventory: { quantityAvailable: generatorStock || 50 }
      };
    });

    updateFormData({
      variants: [...formData.variants, ...newVariants]
    });
    
    // Clear inputs
    setGeneratorColors([]);
    setGeneratorSizes('');
  };

  return (
    <form onSubmit={handleNext}>
      <FormSection title="Generate Variants" description="Enter comma-separated values to automatically generate combinations.">
        <FormGrid>
          <FormGrid columns={2}>
            <FormField label="Colors" required={formData.variants.length === 0}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <ColorInput 
                      value={tempColor} 
                      onChange={setTempColor} 
                      placeholder="Pick color or type hex" 
                    />
                  </div>
                  <button type="button" className="btn btn-outline" onClick={addGeneratorColor} disabled={!tempColor}>
                    Add
                  </button>
                </div>
                {generatorColors.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                    {generatorColors.map((colorStr, i) => {
                      const [name, hex] = colorStr.includes('|') ? colorStr.split('|') : [colorStr, 'transparent'];
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem', backgroundColor: 'var(--surface-sunken)', border: '1px solid var(--border)', borderRadius: '1rem', fontSize: '0.8rem' }}>
                          <span style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: hex }} />
                          <span>{name}</span>
                          <button type="button" onClick={() => removeGeneratorColor(colorStr)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0 0.25rem', color: 'var(--text-muted)' }}>&times;</button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </FormField>
            <FormField label="Sizes (comma separated)" required={formData.variants.length === 0}>
              <input 
                required={formData.variants.length === 0} 
                type="text" 
                className="form-input" 
                placeholder="e.g. S, M, L, XL" 
                value={generatorSizes} 
                onChange={e => setGeneratorSizes(e.target.value)} 
              />
            </FormField>
          </FormGrid>
          <FormField label="Default Stock Qty">
            <input 
              type="number" 
              className="form-input" 
              value={generatorStock} 
              onChange={e => setGeneratorStock(Number(e.target.value))} 
              min={0} 
            />
          </FormField>
          <button type="button" onClick={generateVariants} className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
            Generate Combinations
          </button>
        </FormGrid>
      </FormSection>

      <FormSection title="Variants & Inventory">
        <FormGrid>
          {formData.variants.map((v, idx) => (
            <div key={idx} style={{ padding: '1.5rem', border: '1px solid var(--border)', borderRadius: '0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', backgroundColor: 'var(--bg)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ margin: 0, fontSize: '1.1rem' }}>Variant {idx + 1}</h4>
                <button type="button" onClick={() => removeNestedItem('variants', idx)} style={{ color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 500 }}>Remove Variant</button>
              </div>
              <FormField label="SKU" required>
                <input required type="text" className="form-input" value={v.sku} onChange={e => updateNestedField('variants', idx, 'sku', e.target.value)} />
              </FormField>
              <FormGrid columns={2}>
                <FormField label="Color" required>
                  <ColorInput 
                    value={v.colorValue || ''} 
                    onChange={val => updateNestedField('variants', idx, 'colorValue', val)} 
                    required 
                  />
                </FormField>
                <FormField label="Size" required>
                  <input required type="text" className="form-input" value={v.sizeValue || ''} onChange={e => updateNestedField('variants', idx, 'sizeValue', e.target.value)} />
                </FormField>
                <FormField label="Price Override" required>
                  <input required type="number" className="form-input" value={v.priceOverride || 0} onChange={e => updateNestedField('variants', idx, 'priceOverride', Number(e.target.value))} />
                </FormField>
                <FormField label="Stock Qty">
                  <input type="number" className="form-input" value={v.inventory?.quantityAvailable || 0} onChange={e => updateNestedField('variants', idx, 'inventory.quantityAvailable', Number(e.target.value))} />
                </FormField>
              </FormGrid>
            </div>
          ))}
          <button type="button" onClick={() => addNestedItem('variants', { sku: '', colorValue: '', sizeValue: '', priceOverride: formData.sellingPrice || 0, inventory: { quantityAvailable: 0 } })} className="btn btn-outline" style={{ alignSelf: 'flex-start' }}>
            + Add Variant
          </button>
        </FormGrid>
      </FormSection>

      <FormActions leftContent={
        <button type="button" className="btn btn-outline" onClick={prevStep}>Previous</button>
      }>
        <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 2rem' }}>
          Next Step
        </button>
      </FormActions>
    </form>
  );
}
