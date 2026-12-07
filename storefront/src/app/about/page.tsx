import React from 'react';
import { Container, SectionTitle } from '@dclub/ui';
import styles from '../content-page.module.css';
import JourneyTimeline from './JourneyTimeline';
import { AboutPageContent } from '@dclub/types';
import { notFound } from 'next/navigation';
import { getBaseApiUrl } from '../../api/client';

interface AboutPageData {
  title: string;
  content: AboutPageContent;
  meta_title?: string;
  meta_description?: string;
}

export const revalidate = 60;

async function getAboutPageData(): Promise<AboutPageData | null> {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) return null;
    
    const res = await fetch(`${apiUrl}/system/pages/about`, {
      next: { revalidate: 60 },
    });
    
    if (!res.ok) {
      return null;
    }
    const json = await res.json();
    return json?.data || null;
  } catch (err) {
    console.error('Failed to fetch about page data:', err);
    return null;
  }
}

const fallbackAboutData: AboutPageData = {
  title: 'About DClub',
  meta_title: 'About DClub | Comfort Meets Elegance',
  meta_description: 'Discover the story behind DClub — luxury, comfort, and inclusivity in modern intimate wear.',
  content: {
    hero: {
      title: 'Welcome to DClub',
      subtitle: 'Where comfort meets elegance.',
    },
    mission: {
      title: 'Our Mission',
      content: 'To empower women through thoughtfully crafted pieces that celebrate every shape and size.',
    },
    journey: [
      {
        id: '1',
        year: '2024',
        title: 'The Beginning',
        description: 'DClub was founded with a simple idea: comfort should not compromise style.',
      },
      {
        id: '2',
        year: '2025',
        title: 'Crafted For You',
        description: 'Expanding our premium collections with breathable fabrics and seamless ergonomics.',
      },
    ],
  },
};

export async function generateMetadata() {
  const data = await getAboutPageData() || fallbackAboutData;

  return {
    title: data.meta_title || data.title || 'About Us',
    description: data.meta_description || '',
  };
}

export default async function AboutPage() {
  const data = (await getAboutPageData()) || fallbackAboutData;
  const { content } = data;

  return (
    <div className={styles.page}>
      <Container className={styles.narrow}>
        
        {/* Hero Section */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <SectionTitle title={content.hero?.title || 'About Us'} align="center" />
          {content.hero?.subtitle && (
            <p style={{ fontSize: '1.2rem', color: '#666', marginTop: '1rem' }}>
              {content.hero.subtitle}
            </p>
          )}
        </div>

        {/* Mission Section */}
        {content.mission && (
          <div style={{ marginBottom: '2rem', padding: '1.5rem', background: '#f9f9f9', borderRadius: '12px' }}>
            <h2 style={{ fontSize: '1.75rem', marginBottom: '1rem', color: '#000' }}>
              {content.mission.title}
            </h2>
            <p style={{ fontSize: '1.1rem', lineHeight: 1.6, color: '#333' }}>
              {content.mission.content}
            </p>
          </div>
        )}

        {/* Journey Timeline */}
        {content.journey && content.journey.length > 0 && (
          <JourneyTimeline milestones={content.journey} />
        )}

      </Container>
    </div>
  );
}
