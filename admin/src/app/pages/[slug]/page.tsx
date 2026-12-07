"use client";

import React, { useState, useEffect } from 'react';
import { PrivacySection } from '@dclub/types';
import { apiClient } from '../../../api';
import { Trash2, Plus } from 'lucide-react';
import { useDialog } from '../../../components/ui/DialogContext';
import { useFormSafety } from '../../../components/ui/FormSafetyContext';
import { useParams, useRouter } from 'next/navigation';
import { LoadingBlock } from '../../../components/ui/Spinner';

interface PageContent {
  title: string;
  sections: PrivacySection[];
}

export default function DynamicPageEditor() {
  const params = useParams();
  const router = useRouter();
  const currentSlug = params.slug as string;

  const [content, setContent] = useState<PageContent>({
    title: '',
    sections: [],
  });
  const [slug, setSlug] = useState(currentSlug);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const dialog = useDialog();
  const { registerActiveForm, unregisterActiveForm, setIsDirty } = useFormSafety();

  const initialContentRef = React.useRef<PageContent | null>(null);
  const initialSlugRef = React.useRef<string>(currentSlug);

  useEffect(() => {
    apiClient.get<{ data: { content: PageContent; slug: string } }>(`/system/pages/${currentSlug}`)
      .then((res) => {
        const fetchedContent = res?.data?.content || {
          title: currentSlug.charAt(0).toUpperCase() + currentSlug.slice(1),
          sections: [],
        };
        initialContentRef.current = fetchedContent;
        initialSlugRef.current = res?.data?.slug || currentSlug;
        setContent(fetchedContent);
        setSlug(res?.data?.slug || currentSlug);
      })
      .catch((err) => {
        console.error(`Failed to load ${currentSlug} page:`, err);
        const defaultContent: PageContent = {
          title: currentSlug.charAt(0).toUpperCase() + currentSlug.slice(1),
          sections: [],
        };
        initialContentRef.current = defaultContent;
        initialSlugRef.current = currentSlug;
        setContent(defaultContent);
        setSlug(currentSlug);
        if (err?.message !== 'Page not found') {
          dialog.error({
            title: 'Error Loading Data',
            message: `Could not fetch the page content. Please try refreshing.`,
          });
        }
      })
      .finally(() => {
        setLoading(false);
      });
  }, [currentSlug, dialog]);

  const handleSave = React.useCallback(async () => {
    setSaving(true);
    try {
      // Validate slug
      const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
      if (!cleanSlug) {
        dialog.error({ title: 'Invalid Slug', message: 'URL Slug cannot be empty.' });
        setSaving(false);
        return;
      }

      await apiClient.put(`/admin/pages/${currentSlug}`, {
        title: content.title || cleanSlug,
        content: content,
        slug: cleanSlug,
      });
      setIsDirty(false);
      initialContentRef.current = content;
      initialSlugRef.current = cleanSlug;

      dialog.success({
        title: 'Success',
        message: 'Page has been updated successfully!',
      });

      // If slug changed, navigate to the new admin URL
      if (cleanSlug !== currentSlug) {
        router.replace(`/pages/${cleanSlug}`);
      }
    } catch (err: any) {
      console.error(`Failed to save page:`, err);
      dialog.error({
        title: 'Error Saving Data',
        message: err.message || 'An unexpected error occurred while saving.',
      });
    } finally {
      setSaving(false);
    }
  }, [content, slug, currentSlug, dialog, setIsDirty, router]);

  const saveRef = React.useRef(handleSave);
  saveRef.current = handleSave;

  useEffect(() => {
    registerActiveForm(async () => {
      await saveRef.current();
    });
    return () => unregisterActiveForm();
  }, [registerActiveForm, unregisterActiveForm]);

  useEffect(() => {
    if (!loading) {
      const contentChanged = JSON.stringify(content) !== JSON.stringify(initialContentRef.current);
      const slugChanged = slug !== initialSlugRef.current;
      setIsDirty(contentChanged || slugChanged);
    }
  }, [content, slug, loading, setIsDirty]);

  const addSection = () => {
    setContent((prev) => ({
      ...prev,
      sections: [
        ...(prev.sections || []),
        {
          id: Date.now().toString(),
          title: 'New Section',
          body: '',
        },
      ],
    }));
  };

  const updateSection = (id: string, field: keyof PrivacySection, value: string) => {
    setContent((prev) => ({
      ...prev,
      sections: prev.sections.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      ),
    }));
  };

  const removeSection = (id: string) => {
    setContent((prev) => ({
      ...prev,
      sections: prev.sections.filter((item) => item.id !== id),
    }));
  };

  // Format a readable page name from slug
  const pageName = currentSlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  if (loading) {
    return (
      <LoadingBlock text={`Loading ${pageName} editor...`} size="xl" minHeight="60vh" />
    );
  }

  return (
    <>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <h1 className="page-title">Edit {pageName}</h1>
        </div>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      <div style={{ position: 'relative' }}>

      <div className="card">
        <h3 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.25rem' }}>General Settings</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          The main title and URL slug of the page. The &quot;Last Updated&quot; date will automatically be set to today when you save.
        </p>
        
        <div className="form-group">
          <label className="form-label">Page Title</label>
          <input
            className="form-input"
            value={content.title || ''}
            onChange={(e) => setContent({ ...content, title: e.target.value })}
            placeholder={pageName}
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">URL Slug</label>
          <input
            className="form-input"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
            placeholder="page-url-slug"
            style={{ fontFamily: 'monospace' }}
          />
          <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
            Only lowercase letters, numbers, and hyphens.
          </p>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
          <div>
            <h3 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.25rem' }}>Page Sections</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
              Add paragraphs and sections to detail your page content.
            </p>
          </div>
          <button className="btn btn-outline" onClick={addSection} style={{ display: 'flex', gap: '0.5rem' }}>
            <Plus size={16} /> Add Section
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {(content.sections || []).map((section, index) => (
            <div
              key={section.id}
              style={{
                border: '1px solid var(--border)',
                borderRadius: '0.5rem',
                padding: '1.5rem',
                display: 'flex',
                gap: '1.5rem',
                alignItems: 'flex-start',
                backgroundColor: '#f8fafc',
                position: 'relative'
              }}
            >
              <div style={{ 
                position: 'absolute', 
                top: '1rem', 
                left: '-1rem', 
                background: 'var(--primary)', 
                color: 'white', 
                width: '32px', 
                height: '32px', 
                borderRadius: '50%', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                fontWeight: '600',
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
              }}>
                {index + 1}
              </div>
              
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Section Title</label>
                  <input
                    className="form-input"
                    value={section.title}
                    onChange={(e) => updateSection(section.id, 'title', e.target.value)}
                    placeholder="1. Section Heading"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Paragraph Content</label>
                  <textarea
                    className="form-input"
                    value={section.body}
                    onChange={(e) => updateSection(section.id, 'body', e.target.value)}
                    placeholder="Write the section content here..."
                    rows={4}
                    style={{ resize: 'vertical' }}
                  />
                </div>
              </div>
              
              <button 
                className="btn btn-outline" 
                onClick={() => removeSection(section.id)} 
                style={{ color: 'var(--danger)', borderColor: 'var(--danger)', marginTop: '1.75rem', padding: '0.5rem', display: 'flex' }}
                title="Remove Section"
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
          {(!content.sections || content.sections.length === 0) && (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)', border: '2px dashed var(--border)', borderRadius: '0.5rem', backgroundColor: '#fafafa' }}>
              No sections yet. Click &quot;+ Add Section&quot; to start writing your page content.
            </div>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
