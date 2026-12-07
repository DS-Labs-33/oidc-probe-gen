import React from 'react';
import { useProductWizard } from '../ProductWizardContext';
import { FormSection, FormField, FormGrid, FormActions } from '../../../../../components/forms';
import { Select } from '@dclub/ui';

export function DetailsStep() {
  const { formData, updateFormData, updateNestedField, addNestedItem, removeNestedItem, nextStep, prevStep } = useProductWizard();

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    nextStep();
  };

  return (
    <form onSubmit={handleNext}>
      <FormSection title="Description & Details">
        <FormGrid>
          <FormField label="Full Description" required>
            <textarea 
              required 
              name="fullDescription" 
              className="form-input" 
              rows={6} 
              value={formData.fullDescription} 
              onChange={(e) => updateFormData({ fullDescription: e.target.value })} 
            />
          </FormField>
          
          <FormField label="Product Story">
            <textarea 
              name="productStory" 
              className="form-input" 
              rows={4} 
              value={formData.productStory} 
              onChange={(e) => updateFormData({ productStory: e.target.value })} 
            />
          </FormField>
        </FormGrid>
      </FormSection>


      <FormSection title="Specifications">
        <FormGrid>
          {formData.specifications.map((s, idx) => (
            <div key={idx} style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <input type="text" className="form-input" style={{ width: '200px' }} value={s.key} onChange={e => updateNestedField('specifications', idx, 'key', e.target.value)} placeholder="Spec Name (e.g. Processor)" />
              <input type="text" className="form-input" style={{ flex: 1 }} value={s.value} onChange={e => updateNestedField('specifications', idx, 'value', e.target.value)} placeholder="Value (e.g. Snapdragon 8 Gen 2)" />
              <button type="button" onClick={() => removeNestedItem('specifications', idx)} className="btn btn-outline" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => addNestedItem('specifications', { key: '', value: '' })} className="btn btn-outline" style={{ alignSelf: 'flex-start' }}>+ Add Specification</button>
        </FormGrid>
      </FormSection>

      <FormSection title="Features">
        <FormGrid>
          {formData.features.map((f, idx) => (
            <div key={idx} style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <input type="text" className="form-input" style={{ flex: 1 }} value={f.featureText} onChange={e => updateNestedField('features', idx, 'featureText', e.target.value)} placeholder="Enter feature highlight (e.g. 100% Organic Cotton)" />
              <button type="button" onClick={() => removeNestedItem('features', idx)} className="btn btn-outline" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => addNestedItem('features', { featureText: '', sortOrder: formData.features.length })} className="btn btn-outline" style={{ alignSelf: 'flex-start' }}>+ Add Feature</button>
        </FormGrid>
      </FormSection>

      <FormSection title="Care Instructions">
        <FormGrid>
          {formData.careInstructions.map((c, idx) => (
            <div key={idx} style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <input type="text" className="form-input" style={{ width: '150px' }} value={c.instructionType || ''} onChange={e => updateNestedField('careInstructions', idx, 'instructionType', e.target.value)} placeholder="Type (e.g. WASH)" />
              <input type="text" className="form-input" style={{ flex: 1 }} value={c.description} onChange={e => updateNestedField('careInstructions', idx, 'description', e.target.value)} placeholder="Description (e.g. Hand wash cold)" />
              <button type="button" onClick={() => removeNestedItem('careInstructions', idx)} className="btn btn-outline" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => addNestedItem('careInstructions', { instructionType: '', description: '', sortOrder: formData.careInstructions.length })} className="btn btn-outline" style={{ alignSelf: 'flex-start' }}>+ Add Instruction</button>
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
