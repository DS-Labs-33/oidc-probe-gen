import React from 'react';
import { Container, SectionTitle, Accordion } from '@dclub/ui';
import { contentConfig } from '../../config';
import styles from '../content-page.module.css';

export default function FAQPage() {
  return (
    <div className={styles.page}>
      <Container className={styles.narrow}>
        <SectionTitle title={contentConfig.faq.title} align="center" />
        {contentConfig.faq.groups.map((group) => (
          <div key={group.title} className={styles.faqGroup}>
            <h2 className={styles.faqTitle}>{group.title}</h2>
            <Accordion items={[...group.items]} />
          </div>
        ))}
      </Container>
    </div>
  );
}
