"use client";

import React, { useState, useEffect } from 'react';
import { AboutPageContent, JourneyMilestone } from '@dclub/types';
import { apiClient } from '../../../api';
import { Trash2, Plus } from 'lucide-react';
import { useDialog } from '../../../components/ui/DialogContext';
import { useFormSafety } from '../../../components/ui/FormSafetyContext';
import { useRouter } from 'next/navigation';
import { LoadingBlock } from '../../../components/ui/Spinner';

export default function AboutPageEditor() {
  const router = useRouter();
  const [content, setContent] = useState<AboutPageContent>({
    hero: { title: '', subtitle: '' },
    mission: { title: '', content: '' },
    journey: [],
  });
  const [slug, setSlug] = useState('about');
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const dialog = useDialog();
  const { registerActiveForm, unregisterActiveForm, setIsDirty } = useFormSafety();

  const initialContentRef = React.useRef<AboutPageContent | null>(null);
  const initialSlugRef = React.useRef('about');

  useEffect(() => {
    apiClient.get<{ data: { content: AboutPageContent; slug: string } }>('/system/pages/about')
      .then((res) => {
        const fetchedContent = res?.data?.content || {
          hero: { title: '', subtitle: '' },
          mission: { title: '', content: '' },
          journey: [],
        };
        initialContentRef.current = fetchedContent;
        initialSlugRef.current = res?.data?.slug || 'about';
        setContent(fetchedContent);
        setSlug(res?.data?.slug || 'about');
      })
      .catch((err) => {
        console.error('Failed to load about page:', err);
        const defaultContent: AboutPageContent = {
          hero: { title: '', subtitle: '' },
          mission: { title: '', content: '' },
          journey: [],
        };
        initialContentRef.current = defaultContent;
        initialSlugRef.current = 'about';
        setContent(defaultContent);
        setSlug('about');
        
        if (err?.message !== 'Page not found') {
          dialog.error({
            title: 'Error Loading Data',
            message: 'Could not fetch the about page content. Please try refreshing.',
          });
        }
      })
      .finally(() => {
        setLoading(false);
      });
  }, [dialog]);

  const handleSave = React.useCallback(async () => {
    setSaving(true);
    try {
      const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
      if (!cleanSlug) {
        dialog.error({ title: 'Invalid Slug', message: 'URL Slug cannot be empty.' });
        setSaving(false);
        return;
      }

      await apiClient.put('/admin/pages/about', {
        title: 'About Us',
        content: content,
        slug: cleanSlug,
      });
      setIsDirty(false);
      initialContentRef.current = content;
      initialSlugRef.current = cleanSlug;

      dialog.success({
        title: 'Success',
        message: 'About page has been updated successfully!',
      });

      if (cleanSlug !== 'about') {
        router.replace(`/pages/${cleanSlug}`);
      }
    } catch (err: any) {
      console.error('Failed to save about page:', err);
      dialog.error({
        title: 'Error Saving Data',
        message: err.message || 'An unexpected error occurred while saving.',
      });
    } finally {
      setSaving(false);
    }
  }, [content, slug, dialog, setIsDirty, router]);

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

  const addJourneyMilestone = () => {
    setContent((prev) => ({
      ...prev,
      journey: [
        ...(prev.journey || []),
        {
          id: Date.now().toString(),
          year: new Date().getFullYear().toString(),
          title: 'New Milestone',
          description: '',
        },
      ],
    }));
  };

  const updateJourney = (id: string, field: keyof JourneyMilestone, value: string) => {
    setContent((prev) => ({
      ...prev,
      journey: prev.journey.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      ),
    }));
  };

  const removeJourney = (id: string) => {
    setContent((prev) => ({
      ...prev,
      journey: prev.journey.filter((item) => item.id !== id),
    }));
  };

  if (loading) {
    return (
      <LoadingBlock text="Loading About Us editor..." size="xl" minHeight="60vh" />
    );
  }

  return (
    <>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <h1 className="page-title">Edit &apos;About Us&apos; Page</h1>
        </div>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      <div style={{ position: 'relative' }}>

      <div className="card">
        <h3 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.25rem' }}>General Settings</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          Page URL slug. This determines the URL path on your storefront.
        </p>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">URL Slug</label>
          <input
            className="form-input"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
            placeholder="about"
            style={{ fontFamily: 'monospace' }}
          />
          <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
            Only lowercase letters, numbers, and hyphens.
          </p>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.25rem' }}>Hero Section</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          This is the first thing users see. Keep it catchy.
        </p>
        
        <div className="form-group">
          <label className="form-label">Title</label>
          <input
            className="form-input"
            value={content.hero?.title || ''}
            onChange={(e) => setContent({ ...content, hero: { ...content.hero, title: e.target.value } })}
            placeholder="Welcome to DClub"
          />
        </div>
        
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Subtitle</label>
          <input
            className="form-input"
            value={content.hero?.subtitle || ''}
            onChange={(e) => setContent({ ...content, hero: { ...content.hero, subtitle: e.target.value } })}
            placeholder="Where comfort meets elegance."
          />
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.25rem' }}>Mission Statement</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          Explain your core values and what you aim to achieve.
        </p>
        
        <div className="form-group">
          <label className="form-label">Section Title</label>
          <input
            className="form-input"
            value={content.mission?.title || ''}
            onChange={(e) => setContent({ ...content, mission: { ...content.mission, title: e.target.value } })}
            placeholder="Our Mission"
          />
        </div>
        
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Mission Content</label>
          <textarea
            className="form-input"
            value={content.mission?.content || ''}
            onChange={(e) => setContent({ ...content, mission: { ...content.mission, content: e.target.value } })}
            placeholder="To empower women through..."
            rows={5}
            style={{ resize: 'vertical' }}
          />
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
          <div>
            <h3 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.25rem' }}>Journey Timeline</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
              Add milestones to visually show your company&apos;s growth over the years.
            </p>
          </div>
          <button className="btn btn-outline" onClick={addJourneyMilestone} style={{ display: 'flex', gap: '0.5rem' }}>
            <Plus size={16} /> Add Milestone
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {(content.journey || []).map((milestone, index) => (
            <div
              key={milestone.id}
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
                <div className="form-row">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Year</label>
                    <input
                      className="form-input"
                      value={milestone.year}
                      onChange={(e) => updateJourney(milestone.id, 'year', e.target.value)}
                      placeholder="2026"
                      type="number"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Milestone Title</label>
                    <input
                      className="form-input"
                      value={milestone.title}
                      onChange={(e) => updateJourney(milestone.id, 'title', e.target.value)}
                      placeholder="Global Expansion"
                    />
                  </div>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Description</label>
                  <textarea
                    className="form-input"
                    value={milestone.description}
                    onChange={(e) => updateJourney(milestone.id, 'description', e.target.value)}
                    placeholder="We opened 10 new stores..."
                    rows={3}
                    style={{ resize: 'vertical' }}
                  />
                </div>
              </div>
              
              <button 
                className="btn btn-outline" 
                onClick={() => removeJourney(milestone.id)} 
                style={{ color: 'var(--danger)', borderColor: 'var(--danger)', marginTop: '1.75rem', padding: '0.5rem', display: 'flex' }}
                title="Remove Milestone"
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
          {(!content.journey || content.journey.length === 0) && (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)', border: '2px dashed var(--border)', borderRadius: '0.5rem', backgroundColor: '#fafafa' }}>
              No milestones yet. Click &quot;+ Add Milestone&quot; to start building your journey timeline.
            </div>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
