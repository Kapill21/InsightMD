'use client';

import { Button } from '@/components/ui/button';
import { Upload } from 'lucide-react';

interface ExportToEmrButtonProps {
  onClick: () => void;
  isLoading?: boolean;
  disabled?: boolean;
}

export function ExportToEmrButton({
  onClick,
  isLoading = false,
  disabled = false,
}: ExportToEmrButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled || isLoading}
      className="gap-1.5 border-blue-200 text-blue-700 bg-blue-50 hover:bg-blue-100 hover:text-blue-800"
      title="Export latest visit summary to EMR"
    >
      <Upload size={13} />
      {isLoading ? 'Exporting...' : 'Export to EMR'}
    </Button>
  );
}
