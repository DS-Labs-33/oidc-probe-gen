import React from 'react';
import { JourneyMilestone } from '@dclub/types';
import styles from './JourneyTimeline.module.css';

interface Props {
  milestones: JourneyMilestone[];
}

export default function JourneyTimeline({ milestones }: Props) {
  if (!milestones || milestones.length === 0) return null;

  // Sort milestones by year chronologically
  const sortedMilestones = [...milestones].sort((a, b) => parseInt(a.year) - parseInt(b.year));

  return (
    <div className={styles.timelineContainer}>
      <h2 className={styles.timelineHeader}>Our Journey</h2>
      <div className={styles.timeline}>
        {sortedMilestones.map((milestone, index) => (
          <div key={milestone.id} className={styles.timelineItem}>
            <div className={styles.timelinePoint}>
              <div className={styles.timelineDot}></div>
              {index !== sortedMilestones.length - 1 && <div className={styles.timelineLine}></div>}
            </div>
            <div className={styles.timelineContent}>
              <div className={styles.timelineYear}>{milestone.year}</div>
              <h3 className={styles.timelineTitle}>{milestone.title}</h3>
              <p className={styles.timelineDesc}>{milestone.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
