import React from 'react';
import { useProductWizard } from '../ProductWizardContext';
import { FormSection, FormActions } from '../../../../../components/forms';

export function MediaStep() {
  const { formData, colorMediaItems, setColorMediaItems, nextStep, prevStep } = useProductWizard();

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    nextStep();
  };

  const handleColorMediaChange = (color: string, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      e.target.value = '';
      const newItems = files.map(file => ({
        url: URL.createObjectURL(file),
        file,
        isExisting: false
      }));
      setColorMediaItems(prev => ({
        ...prev,
        [color]: [...(prev[color] || []), ...newItems]
      }));
    }
  };

  const removeColorMedia = (color: string, index: number) => {
    setColorMediaItems(prev => {
      const items = prev[color] || [];
      return {
        ...prev,
        [color]: items.filter((_, i) => i !== index)
      };
    });
  };

  const moveColorMedia = (color: string, index: number, direction: 'left' | 'right') => {
    setColorMediaItems(prev => {
      const newItems = [...(prev[color] || [])];
      if (direction === 'left' && index > 0) {
        [newItems[index - 1], newItems[index]] = [newItems[index], newItems[index - 1]];
      } else if (direction === 'right' && index < newItems.length - 1) {
        [newItems[index + 1], newItems[index]] = [newItems[index], newItems[index + 1]];
      }
      return { ...prev, [color]: newItems };
    });
  };

  const uniqueColors = Array.from(new Set(formData.variants.map((v: any) => v.colorValue).filter(Boolean))) as string[];

  return (
    <form onSubmit={handleNext}>
      <FormSection 
        title="Color Images & Product Photography" 
        description="Upload product images for each color variant. These appear on product cards across the shop, search, and the product detail page gallery."
      >
        {/* Product Image Dimension Specification Banner */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          padding: '1rem 1.25rem',
          marginBottom: '1.5rem',
          backgroundColor: 'var(--bg-subtle, #f8f9fa)',
          border: '1px solid var(--border, #e2e8f0)',
          borderRadius: '8px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary, #1e293b)' }}>Required Product Image Specifications</span>
              <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: 600 }}>3:4 Portrait Ratio</span>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#334155', fontWeight: 500 }}>Recommended: <strong>1200 × 1600 px</strong></span>
              <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#334155', fontWeight: 500 }}>Minimum: <strong>900 × 1200 px</strong></span>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted, #64748b)', lineHeight: 1.45 }}>
            &bull; <strong>Fits Product Cards & Gallery:</strong> Both catalog cards and product detail gallery use a fixed <strong>3:4 aspect ratio</strong>. Uploading 3:4 images guarantees zero unwanted cropping, stretching, or white borders.<br />
            &bull; <strong>Framing & Background:</strong> Center the model/product with ~8–10% breathing room on all sides. Use clean solid white (<code>#FFFFFF</code>) or soft neutral background.<br />
            &bull; <strong>Format & Performance:</strong> WebP, JPG, or PNG (recommended &lt; 300 KB for fast loading, max 5 MB). The first image will be set as the <strong>Primary Display Image</strong>.
          </p>
        </div>
        {uniqueColors.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No colors defined in variants. Go back and generate or add variants with colors first.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem' }}>
            {uniqueColors.map(color => {
              const items = colorMediaItems[color] || [];

              return (
                <div key={color} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '1.5rem', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {color.includes('|') && (
                        <span style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '50%',
                          backgroundColor: color.split('|')[1]?.trim() || 'transparent',
                          border: '1px solid var(--border)',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                          display: 'inline-block'
                        }} />
                      )}
                      <span style={{ fontWeight: 600, fontSize: '1.1rem' }}>
                        {color.includes('|') ? color.split('|')[0]?.trim() : color}
                      </span>
                    </div>
                    <label style={{ cursor: 'pointer', padding: '0.5rem 1rem', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: 500, fontSize: '0.875rem' }}>
                      + Add Images
                      <input type="file" multiple accept="image/*" onChange={(e) => handleColorMediaChange(color, e)} style={{ display: 'none' }} title={`Upload image for ${color}`} />
                    </label>
                  </div>
                  {items.length > 0 ? (
                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                      {items.map((item, idx) => (
                        <div key={idx} style={{ position: 'relative', width: '100px', height: '133px', aspectRatio: '3 / 4', borderRadius: '0.5rem', overflow: 'hidden', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
                          <div style={{ flex: 1, position: 'relative', backgroundColor: 'var(--bg-subtle)' }}>
                            <img src={item.url} alt={`${color} ${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            {idx === 0 && (
                              <span style={{ position: 'absolute', top: 4, left: 4, backgroundColor: 'var(--primary)', color: 'white', fontSize: '10px', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>Primary</span>
                            )}
                            <button type="button" onClick={() => removeColorMedia(color, idx)} style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(255,0,0,0.8)', color: 'white', border: 'none', borderRadius: '50%', width: '20px', height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>&times;</button>
                          </div>
                          <div style={{ display: 'flex', borderTop: '1px solid var(--border)', height: '24px' }}>
                            <button type="button" disabled={idx === 0} onClick={() => moveColorMedia(color, idx, 'left')} style={{ flex: 1, border: 'none', background: idx === 0 ? '#f0f0f0' : 'white', cursor: idx === 0 ? 'not-allowed' : 'pointer', borderRight: '1px solid var(--border)' }}>&larr;</button>
                            <button type="button" disabled={idx === items.length - 1} onClick={() => moveColorMedia(color, idx, 'right')} style={{ flex: 1, border: 'none', background: idx === items.length - 1 ? '#f0f0f0' : 'white', cursor: idx === items.length - 1 ? 'not-allowed' : 'pointer' }}>&rarr;</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.875rem' }}>No images uploaded for {color} yet.</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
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
