'use client';

import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, X } from 'lucide-react';

interface ImagePreviewProps {
  file: File;
  onRemove: () => void;
}

export function ImagePreview({ file, onRemove }: ImagePreviewProps) {
  const [url, setUrl] = useState<string>('');
  const isImage = file.type.startsWith('image/');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const fileSizeLabel =
    file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;

  return (
    <div className="relative w-52 h-16 rounded-lg border border-border bg-card overflow-hidden group shadow-sm">
      <div className="flex h-full items-center gap-3 px-2.5 pr-8">
        <div className="w-10 h-10 rounded-md bg-muted flex items-center justify-center shrink-0 overflow-hidden">
          {isImage && url ? (
            <img src={url} alt={file.name} className="w-full h-full object-cover" />
          ) : isImage ? (
            <ImageIcon size={16} className="text-muted-foreground" />
          ) : (
            <FileText size={16} className="text-muted-foreground" />
          )}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground truncate" title={file.name}>
            {file.name}
          </p>
          <p className="text-[10px] text-muted-foreground truncate">
            {file.type || 'document'} · {fileSizeLabel}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onRemove}
        className="absolute right-1 top-1 w-5 h-5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
        title="Remove attachment"
      >
        <X size={12} className="text-white" />
      </button>
    </div>
  );
}
