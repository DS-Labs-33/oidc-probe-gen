import React from 'react';
import { Container, EmptyState, Button } from '@dclub/ui';
import Link from 'next/link';
import { contentConfig } from '../config';
import { routes } from '../routes';
import styles from './not-found.module.css';

export default function NotFound() {
  return (
    <Container className={styles.container}>
      <EmptyState
        title={contentConfig.system.notFoundTitle}
        description={contentConfig.system.notFoundDescription}
        action={<Link href={routes.public.home}><Button as="span">{contentConfig.system.goHome}</Button></Link>}
      />
    </Container>
  );
}
