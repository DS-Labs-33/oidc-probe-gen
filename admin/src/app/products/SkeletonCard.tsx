import { Spinner } from '../../components/ui/Spinner';

export default function SkeletonCard() {
  return (
    <div
      style={{
        border: '1px solid var(--border)',
        borderRadius: '12px',
        overflow: 'hidden',
        backgroundColor: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '380px',
      }}
    >
      <Spinner size="md" />
    </div>
  );
}
