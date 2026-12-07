import React from 'react';
import { useProductWizard } from '../ProductWizardContext';
import { FormSection, FormField, FormGrid, FormActions } from '../../../../../components/forms';
import { Select } from '@dclub/ui';

export function StatusStep({ onSubmit }: { onSubmit: (e: React.FormEvent) => void }) {
  const { formData, updateFormData, promotionalBanners, setPromotionalBanners, isSaving, prevStep } = useProductWizard();

  const addPromotionalBanner = () => {
    setPromotionalBanners(prev => [...prev, {
      id: Math.random().toString(36).substring(7),
      desktopUrl: '', mobileUrl: ''
    }]);
  };

  const removePromotionalBanner = (index: number) => {
    setPromotionalBanners(prev => prev.filter((_, i) => i !== index));
  };

  const updatePromotionalBannerFile = (index: number, type: 'desktopFile' | 'mobileFile', file: File) => {
    const newB = [...promotionalBanners];
    newB[index][type] = file;
    // Set a temporary local URL for preview
    const tempUrl = URL.createObjectURL(file);
    if (type === 'desktopFile') newB[index].desktopUrl = tempUrl;
    if (type === 'mobileFile') newB[index].mobileUrl = tempUrl;
    setPromotionalBanners(newB);
  };

  return (
    <form onSubmit={onSubmit}>
      <FormSection 
        title="Product Page Promotional Banners" 
        description="Add promotional mid-page editorial banners displayed on the product detail page. Upload specific sizes for desktop and mobile."
      >
        {/* Promotional Banner Specification Callout */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1rem',
          padding: '1rem 1.25rem',
          marginBottom: '1.5rem',
          backgroundColor: 'var(--bg-subtle, #f8f9fa)',
          border: '1px solid var(--border, #e2e8f0)',
          borderRadius: '8px'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary, #1e293b)' }}>Desktop Promotional Banner</span>
              <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: 600 }}>1440 × 480 px (3:1)</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted, #64748b)', lineHeight: 1.4 }}>
              Wide landscape banner spanning the container width. Recommended: <strong>1440 × 480 px</strong> (or 1200 × 400 px, 3:1 ratio). Format: WebP or JPG (&lt; 200 KB).
            </p>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary, #1e293b)' }}>Mobile Promotional Banner</span>
              <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#fdf2f8', color: '#9d174d', fontWeight: 600 }}>1080 × 720 px (3:2)</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted, #64748b)', lineHeight: 1.4 }}>
              Mobile banner displayed on small screens. Recommended: <strong>1080 × 720 px</strong> (3:2 ratio) or <strong>1080 × 1080 px</strong> (1:1 square). Format: WebP or JPG (&lt; 150 KB).
            </p>
          </div>
          <div style={{
            gridColumn: '1 / -1',
            paddingTop: '0.75rem',
            borderTop: '1px dashed var(--border, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#ecfdf5', color: '#047857', fontWeight: 600 }}>Seamless Continuous Slicing</span>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted, #64748b)', lineHeight: 1.4 }}>
              Continuous banners connect flush edge-to-edge with <strong>0px space</strong>. You can slice one large continuous infographic or rich story into Banner 1, Banner 2, etc., and they will seamlessly fuse into one single tall banner on the product page.
            </span>
          </div>
        </div>

        <FormGrid>
          {promotionalBanners.map((banner, idx) => (
            <div key={banner.id} style={{ padding: '1.5rem', border: '1px solid var(--border)', borderRadius: '0.5rem', backgroundColor: 'var(--bg)', position: 'relative' }}>
              <button type="button" onClick={() => removePromotionalBanner(idx)} style={{ position: 'absolute', top: '1rem', right: '1rem', color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 500 }}>Remove</button>
              <h4 style={{ margin: '0 0 1rem 0' }}>Banner {idx + 1}</h4>
              
              <FormGrid columns={2}>
                <FormField 
                  label="Desktop Image (1440 × 480 px)" 
                  hint="Recommended: 1440 × 480 px (3:1 wide landscape, max 200 KB)"
                >
                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ cursor: 'pointer', padding: '0.5rem 1rem', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: 500, fontSize: '0.875rem', display: 'inline-block' }}>
                      Choose Image
                      <input type="file" accept="image/*" onChange={e => e.target.files?.[0] && updatePromotionalBannerFile(idx, 'desktopFile', e.target.files[0])} style={{ display: 'none' }} />
                    </label>
                    {banner.desktopFile && <span style={{ marginLeft: '1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{banner.desktopFile.name}</span>}
                  </div>
                  {banner.desktopUrl && (
                    <div style={{ height: '140px', aspectRatio: '3 / 1', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '0.5rem', overflow: 'hidden', backgroundColor: 'var(--surface-raised)' }}>
                      <img src={banner.desktopUrl} alt="Desktop preview" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '0.5rem' }} />
                    </div>
                  )}
                </FormField>

                <FormField 
                  label="Mobile Image (1080 × 720 px)" 
                  hint="Recommended: 1080 × 720 px (3:2) or 1080 × 1080 px (1:1 square, max 150 KB)"
                >
                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ cursor: 'pointer', padding: '0.5rem 1rem', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: 500, fontSize: '0.875rem', display: 'inline-block' }}>
                      Choose Image
                      <input type="file" accept="image/*" onChange={e => e.target.files?.[0] && updatePromotionalBannerFile(idx, 'mobileFile', e.target.files[0])} style={{ display: 'none' }} />
                    </label>
                    {banner.mobileFile && <span style={{ marginLeft: '1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{banner.mobileFile.name}</span>}
                  </div>
                  {banner.mobileUrl && (
                    <div style={{ height: '140px', aspectRatio: '3 / 2', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '0.5rem', overflow: 'hidden', backgroundColor: 'var(--surface-raised)' }}>
                      <img src={banner.mobileUrl} alt="Mobile preview" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '0.5rem' }} />
                    </div>
                  )}
                </FormField>
              </FormGrid>
            </div>
          ))}
          <button type="button" onClick={addPromotionalBanner} className="btn btn-outline" style={{ alignSelf: 'flex-start' }}>
            + Add Promotional Banner
          </button>
        </FormGrid>
      </FormSection>

      <FormSection title="Visibility Status">
        <FormGrid>
          <FormField label="Status" required>
            <Select 
              options={[
                { label: 'Published (Visible)', value: 'PUBLISHED' },
                { label: 'Draft (Hidden)', value: 'DRAFT' },
                { label: 'Archived', value: 'ARCHIVED' }
              ]}
              value={formData.status}
              onChange={(val) => updateFormData({ status: val as any })}
            />
          </FormField>
        </FormGrid>
      </FormSection>

      <FormActions leftContent={
        <button type="button" className="btn btn-outline" onClick={prevStep} disabled={isSaving}>Previous</button>
      }>
        <span />
      </FormActions>
    </form>
  );
}
