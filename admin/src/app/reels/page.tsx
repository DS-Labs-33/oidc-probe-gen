'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Clapperboard, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import { apiClient, apiEndpoints } from '@/api';
import { useDialog } from '@/components/ui/DialogContext';
import { LoadingBlock } from '@/components/ui/Spinner';
import styles from './reels.module.css';

const MAX_REELS = 24;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ACCEPTED_EXTS = new Set(['.mp4', '.m4v', '.webm', '.mov']);

function isSupportedVideo(file: File): boolean {
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  return ACCEPTED_TYPES.has(file.type) || ACCEPTED_EXTS.has(ext);
}

export default function ReelsManagementPage() {
  const dialog = useDialog();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [reels, setReels] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unmutedUrl, setUnmutedUrl] = useState<string | null>(null);

  const loadReels = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const res = await apiClient.get<{ data: Record<string, any> }>('/admin/settings');
      const raw = res?.data?.influencer_reels;
      setReels(Array.isArray(raw) ? raw.filter((u): u is string => typeof u === 'string') : []);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not load community reels');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReels();
  }, [loadReels]);

  const persistReels = async (nextReels: string[], previousReels: string[]) => {
    setSaving(true);
    setErrorMessage(null);
    try {
      const res = await apiClient.put<{ data: { influencer_reels?: string[] } }>('/admin/settings', {
        influencer_reels: nextReels,
      });
      if (Array.isArray(res?.data?.influencer_reels)) {
        setReels(res.data.influencer_reels);
      }
    } catch (err: any) {
      setReels(previousReels);
      setErrorMessage(err?.message || 'Could not update reels');
      dialog.error({
        title: 'Save failed',
        message: err?.message || 'Could not update community reels',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0 || uploading || saving) return;

    if (reels.length + files.length > MAX_REELS) {
      setErrorMessage(`You can showcase up to ${MAX_REELS} reel videos on the homepage`);
      return;
    }

    for (const file of files) {
      if (!isSupportedVideo(file)) {
        setErrorMessage(`"${file.name}" is not a supported video. Upload MP4, WebM, or MOV files.`);
        return;
      }
      if (file.size > MAX_VIDEO_BYTES) {
        setErrorMessage(`"${file.name}" exceeds the 50 MB file size limit`);
        return;
      }
    }

    setUploading(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      for (const file of files) {
        formData.append('file', file);
      }

      const res = await apiClient.post<{ data: { urls?: string[]; url?: string }; warnings?: string[] }>(
        `${apiEndpoints.media}/upload-video`,
        formData,
        { timeout: 180000 }
      );

      const uploadedUrls = res?.data?.urls?.length
        ? res.data.urls
        : res?.data?.url
        ? [res.data.url]
        : [];

      if (uploadedUrls.length === 0) {
        throw new Error('No uploaded video URLs were returned');
      }

      const previousReels = reels;
      const nextReels = [...reels, ...uploadedUrls.filter((u) => !reels.includes(u))];
      setReels(nextReels);
      await persistReels(nextReels, previousReels);

      dialog.success({
        title: 'Reels uploaded',
        message: `Added ${uploadedUrls.length} ${uploadedUrls.length === 1 ? 'video' : 'videos'} to the homepage showcase`,
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Video upload failed');
      dialog.error({
        title: 'Upload failed',
        message: err?.message || 'Could not upload video',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= reels.length || saving || uploading) return;

    const previousReels = reels;
    const nextReels = [...reels];
    const [moved] = nextReels.splice(index, 1);
    nextReels.splice(targetIndex, 0, moved);
    setReels(nextReels);
    await persistReels(nextReels, previousReels);
  };

  const handleRemove = (url: string, index: number) => {
    if (saving || uploading) return;
    dialog.confirm({
      title: 'Remove reel video',
      message: `Remove video #${index + 1} from the homepage? This will permanently delete the uploaded clip.`,
      confirmText: 'Remove video',
      onConfirm: async () => {
        const previousReels = reels;
        const nextReels = reels.filter((item) => item !== url);
        if (unmutedUrl === url) setUnmutedUrl(null);
        setReels(nextReels);
        await persistReels(nextReels, previousReels);
      },
    });
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Community reels</h1>
          <p className="page-subtitle">
            Upload vertical mobile try-on videos displayed on the storefront homepage
          </p>
        </div>
        <div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || saving || reels.length >= MAX_REELS}
          >
            <Upload size={14} strokeWidth={1.5} />
            <span>{uploading ? 'Uploading...' : 'Upload video'}</span>
          </button>
        </div>
      </div>

      <div className="page-container">
        {loading ? (
          <LoadingBlock text="Loading reels..." size="lg" minHeight="280px" />
        ) : (
          <div className={styles.stack}>
            <div className={styles.uploadCard}>
              <div className={styles.uploadHeader}>
                <div>
                  <h2 className={styles.uploadTitle}>Upload mobile reels</h2>
                  <p className={styles.uploadSubtitle}>
                    Videos autoplay muted in a loop on the homepage; shoppers tap to unmute
                  </p>
                </div>
                <span className={styles.specBadge}>9:16 portrait &middot; MP4/WebM/MOV &middot; max 50 MB</span>
              </div>

              <div
                className={`${styles.dropzone} ${dragActive ? styles.dropzoneActive : ''} ${
                  uploading ? styles.dropzoneDisabled : ''
                }`}
                onClick={() => !uploading && !saving && fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!uploading && !saving) setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files?.length) {
                    handleUploadFiles(e.dataTransfer.files);
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !uploading && !saving) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <div className={styles.dropzoneIcon}>
                  <Upload size={18} strokeWidth={1.5} />
                </div>
                <p className={styles.dropzoneTitle}>
                  {uploading ? 'Uploading video files...' : 'Drop mobile videos here or click to browse'}
                </p>
                <p className={styles.dropzoneMeta}>
                  {reels.length} of {MAX_REELS} slots used
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov"
                  multiple
                  disabled={uploading || saving}
                  onChange={(e) => e.target.files && handleUploadFiles(e.target.files)}
                  style={{ display: 'none' }}
                />
              </div>

              {errorMessage && <div className={styles.errorBanner}>{errorMessage}</div>}
            </div>

            {reels.length === 0 ? (
              <div className={styles.emptyCard}>
                <div className={styles.emptyIcon}>
                  <Clapperboard size={18} strokeWidth={1.5} />
                </div>
                <h2 className={styles.emptyTitle}>No reel videos uploaded</h2>
                <p className={styles.emptyText}>
                  Upload at least one mobile portrait video to display the reels section on the homepage
                </p>
              </div>
            ) : (
              <>
                <div className={styles.sectionBar}>
                  <span className={styles.sectionCount}>
                    {reels.length} {reels.length === 1 ? 'reel' : 'reels'} active on homepage
                  </span>
                  {saving && <span className={styles.sectionCount}>Saving order...</span>}
                </div>

                <div className={styles.grid}>
                  {reels.map((url, index) => {
                    const isUnmuted = unmutedUrl === url;
                    return (
                      <div key={url} className={styles.reelCard}>
                        <div className={styles.videoStage}>
                          <video
                            src={url}
                            muted={!isUnmuted}
                            autoPlay
                            loop
                            playsInline
                            preload="metadata"
                            className={styles.videoElement}
                          />
                          <span className={styles.orderBadge}>#{index + 1}</span>
                          <button
                            type="button"
                            className={styles.soundBtn}
                            onClick={() => setUnmutedUrl(isUnmuted ? null : url)}
                            aria-label={isUnmuted ? 'Mute preview' : 'Unmute preview'}
                            title={isUnmuted ? 'Mute preview' : 'Unmute preview'}
                          >
                            {isUnmuted ? <Volume2 size={15} strokeWidth={1.5} /> : <VolumeX size={15} strokeWidth={1.5} />}
                          </button>
                        </div>

                        <div className={styles.cardFooter}>
                          <div className={styles.reorderGroup}>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              onClick={() => handleMove(index, -1)}
                              disabled={index === 0 || saving || uploading}
                              aria-label={`Move reel ${index + 1} earlier`}
                              title="Move earlier"
                            >
                              <ArrowLeft size={14} strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              onClick={() => handleMove(index, 1)}
                              disabled={index === reels.length - 1 || saving || uploading}
                              aria-label={`Move reel ${index + 1} later`}
                              title="Move later"
                            >
                              <ArrowRight size={14} strokeWidth={1.5} />
                            </button>
                          </div>

                          <button
                            type="button"
                            className={styles.removeBtn}
                            onClick={() => handleRemove(url, index)}
                            disabled={saving || uploading}
                            aria-label={`Remove reel ${index + 1}`}
                          >
                            <Trash2 size={14} strokeWidth={1.5} />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
