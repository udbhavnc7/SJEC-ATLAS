import { useState, useCallback } from 'react';
import { Share2, Check } from 'lucide-react';
import { Button } from './Button';

interface Props {
  url?: string;
  title?: string;
  size?: 'sm' | 'md';
}

export function ShareButton({ url, title, size = 'sm' }: Props) {
  const [copied, setCopied] = useState(false);

  const handleShare = useCallback(async () => {
    const shareUrl = url ?? window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: title ?? 'SJEC ATLAS', url: shareUrl });
        return;
      } catch { /* user cancelled */ }
    }
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [url, title]);

  return (
    <Button variant="outline" size={size} className="min-h-[44px]" onClick={handleShare}>
      {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
      {copied ? 'Copied!' : 'Share'}
    </Button>
  );
}
