import React from 'react';
import { useProductWizard } from '../ProductWizardContext';
import { FormSection, FormField, FormGrid, FormActions } from '../../../../../components/forms';

export function PricingStep() {
  const { formData, updateFormData, nextStep, prevStep } = useProductWizard();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const updatedValue = Number(value);
    
    const updates: any = { [name]: updatedValue };

    if (name === 'mrp' || name === 'sellingPrice') {
      const currentMrp = name === 'mrp' ? updatedValue : Number(formData.mrp);
      const currentSp = name === 'sellingPrice' ? updatedValue : Number(formData.sellingPrice);
      if (currentMrp > 0 && currentSp >= 0 && currentMrp >= currentSp) {
        updates.discountPercentage = Math.round(((currentMrp - currentSp) / currentMrp) * 100);
      } else {
        updates.discountPercentage = 0;
      }
    }

    updateFormData(updates);
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    nextStep();
  };

  return (
    <form onSubmit={handleNext}>
      <FormSection title="Pricing">
        <FormGrid>
          <FormGrid columns={2}>
            <FormField label="MRP" required>
              <input 
                required 
                type="number" 
                name="mrp" 
                className="form-input" 
                value={formData.mrp} 
                onChange={handleChange} 
                min={0} 
              />
            </FormField>
            
            <FormField label="Selling Price" required>
              <input 
                required 
                type="number" 
                name="sellingPrice" 
                className="form-input" 
                value={formData.sellingPrice} 
                onChange={handleChange} 
                min={0} 
              />
            </FormField>
          </FormGrid>

          <FormGrid columns={2}>
            <FormField label="Discount Percentage" required>
              <input 
                required 
                type="number" 
                name="discountPercentage" 
                className="form-input" 
                value={formData.discountPercentage} 
                onChange={handleChange} 
                min={0} 
                max={100} 
              />
            </FormField>

            <FormField label="GST %" required>
              <input 
                required 
                type="number" 
                name="gst" 
                className="form-input" 
                value={formData.gst} 
                onChange={handleChange} 
                min={0} 
              />
            </FormField>
          </FormGrid>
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
