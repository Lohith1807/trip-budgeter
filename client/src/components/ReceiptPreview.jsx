import { useEffect, useState } from 'react';
import { FileText, Maximize2, X } from 'lucide-react';
import { api } from '../api/client';
import { formatBytes } from '../utils/imageCompress';
import { Button, Skeleton } from './ui';

export function ReceiptPreview({ receipt }) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!receipt?.id) return;
    let active = true;
    let createdUrl = '';

    setLoading(true);
    api
      .get(`/receipts/${receipt.id}`, { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(res.data);
        setObjectUrl(createdUrl);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [receipt?.id]);

  if (!receipt) return null;

  const isPdf = receipt.mimeType === 'application/pdf';

  return (
    <div className="space-y-2 rounded-lg border border-line bg-subtle/50 p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ink truncate">
          {receipt.originalName || 'Attached receipt'}
        </span>
        <span className="shrink-0 text-muted">{formatBytes(receipt.sizeBytes)}</span>
      </div>

      {loading ? (
        <Skeleton className="h-36 w-full" />
      ) : isPdf && objectUrl ? (
        <a href={objectUrl} target="_blank" rel="noreferrer">
          <Button type="button" variant="secondary" size="sm">
            <FileText className="h-3.5 w-3.5 text-muted" />
            Open PDF receipt
          </Button>
        </a>
      ) : objectUrl ? (
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          className="group relative block w-full overflow-hidden rounded-lg border border-line bg-surface"
        >
          <img
            src={objectUrl}
            alt={receipt.originalName || 'Receipt'}
            className="max-h-48 w-full object-contain"
          />
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-[11px] text-white">
            <Maximize2 className="h-3 w-3" />
            View
          </span>
        </button>
      ) : null}

      {lightboxOpen && objectUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close receipt preview"
            className="fixed right-4 top-4 rounded-full bg-surface/90 p-2 text-ink shadow-float"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={objectUrl}
            alt={receipt.originalName || 'Receipt'}
            className="max-h-[90vh] max-w-full rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
