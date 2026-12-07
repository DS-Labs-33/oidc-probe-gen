'use client';

import React, { useState } from 'react';
import { Container, Grid, Input, Textarea, Button, SectionTitle, Card } from '@dclub/ui';
import { MapPin, Mail, Phone, CheckCircle2 } from 'lucide-react';
import { appConfig, contentConfig } from '../../config';
import styles from './page.module.css';

export default function ContactPage() {
  const [siteSettings, setSiteSettings] = useState({
    address: appConfig.company.address,
    email: appConfig.company.supportEmail,
    phone: appConfig.company.phone,
  });

  React.useEffect(() => {
    fetch('/api/v1/system/settings')
      .then(res => res.json())
      .then(json => {
        if (json?.data) {
          setSiteSettings({
            address: json.data.address || appConfig.company.address,
            email: json.data.contact_email || appConfig.company.supportEmail,
            phone: json.data.phone_display || json.data.contact_phone || appConfig.company.phone,
          });
        }
      })
      .catch(() => {});
  }, []);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    subject: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.firstName || !formData.email || !formData.message) return;

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
      setFormData({
        firstName: '',
        lastName: '',
        email: '',
        subject: '',
        message: '',
      });
    }, 600);
  };

  return (
    <div className={styles.contactPage}>
      <Container>
        <SectionTitle title={contentConfig.contact.title} align="center" />
        <p className={styles.intro}>{contentConfig.contact.intro}</p>

        <Grid columns={{ mobile: 1, desktop: 2 }} gap={48}>
          <div>
            <Card padding="lg">
              {submitted ? (
                <div style={{ textAlign: 'center', padding: '32px 16px' }}>
                  <CheckCircle2 size={48} color="#059669" style={{ marginBottom: 16 }} />
                  <h3 style={{ fontSize: '20px', fontWeight: 600, marginBottom: 8 }}>Message Sent!</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: 24 }}>
                    Thank you for reaching out to DClub. Our customer support team will get back to you within 24 hours.
                  </p>
                  <Button size="md" variant="outline" onClick={() => setSubmitted(false)}>
                    Send Another Message
                  </Button>
                </div>
              ) : (
                <form className={styles.form} onSubmit={handleSubmit}>
                  <Grid columns={{ mobile: 1, tablet: 2 }} gap={24}>
                    <Input
                      label={contentConfig.contact.firstName}
                      placeholder={contentConfig.contact.firstNamePlaceholder}
                      required
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    />
                    <Input
                      label={contentConfig.contact.lastName}
                      placeholder={contentConfig.contact.lastNamePlaceholder}
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    />
                  </Grid>
                  <Input
                    label={contentConfig.contact.email}
                    type="email"
                    placeholder={contentConfig.contact.emailPlaceholder}
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                  <Input
                    label={contentConfig.contact.subject}
                    placeholder={contentConfig.contact.subjectPlaceholder}
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  />
                  <Textarea
                    label={contentConfig.contact.message}
                    placeholder={contentConfig.contact.messagePlaceholder}
                    rows={5}
                    required
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  />
                  <Button
                    type="submit"
                    size="lg"
                    className={styles.submitButton}
                    disabled={isSubmitting || !formData.firstName || !formData.email || !formData.message}
                  >
                    {isSubmitting ? 'Sending...' : contentConfig.forms.sendMessage}
                  </Button>
                </form>
              )}
            </Card>
          </div>

          <div className={styles.infoColumn}>
            <div className={styles.contactList}>
              <div className={styles.contactItem}>
                <MapPin className={styles.contactIcon} />
                <div>
                  <h4 className={styles.contactTitle}>{contentConfig.contact.visitUs}</h4>
                  <p className={styles.contactText}>{siteSettings.address}</p>
                </div>
              </div>
              <div className={styles.contactItem}>
                <Mail className={styles.contactIcon} />
                <div>
                  <h4 className={styles.contactTitle}>{contentConfig.contact.emailUs}</h4>
                  <p className={styles.contactText}>{siteSettings.email}</p>
                </div>
              </div>
              <div className={styles.contactItem}>
                <Phone className={styles.contactIcon} />
                <div>
                  <h4 className={styles.contactTitle}>{contentConfig.contact.callUs}</h4>
                  <p className={styles.contactText}>{siteSettings.phone}</p>
                </div>
              </div>
            </div>

            <div className={styles.mapPlaceholder}>{contentConfig.contact.mapPlaceholder}</div>
          </div>
        </Grid>
      </Container>
    </div>
  );
}
