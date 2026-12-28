import React, { useState } from 'react';
import { captureBill } from '../../utils/k23PdfExporter';
import { Share2, Loader2 } from 'lucide-react';

interface Props {
  targetRef: React.RefObject<HTMLElement>;
  invoiceCode: string;
  roomTitle?: string;
  className?: string;
}

export const ShareBillButton: React.FC<Props> = ({
  targetRef,
  invoiceCode,
  roomTitle = 'phong',
  className = '',
}) => {
  const [loading, setLoading] = useState(false);


  const handleShare = async () => {
    if (!targetRef.current) return;
    setLoading(true);

    try {
      const canvas = await captureBill(targetRef.current);
      if (!canvas) return;

      const fileName = `Bill-${roomTitle.replace(/\s+/g, '-')}-${invoiceCode}.png`;

      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('Không tạo được ảnh');
      const file = new File([blob], fileName, {type:'image/png'});
      if (navigator.canShare?.({files:[file]})) {
        try { await navigator.share({title:invoiceCode, files:[file]}); return; }
        catch (err) { if ((err as Error).name==='AbortError') return; }
      }
      downloadDataUrl(canvas.toDataURL('image/png'), fileName);
    } catch (error) {
      console.error('[ShareBillButton] capture error:', error);
      alert('Không thể xuất ảnh hóa đơn. Vui lòng thử lại!');
    } finally {
      setLoading(false);
    }
  };

  const downloadDataUrl = (dataUrl: string, fileName: string) => {
    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    link.click();
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      disabled={loading}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md hover:from-emerald-700 hover:to-teal-700 active:scale-95 transition-all disabled:opacity-60 ${className}`}
      title="Xuất ảnh hóa đơn đẹp gửi Zalo"
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Đang tạo ảnh bill...</span>
        </>
      ) : (
        <>
          <Share2 className="w-4 h-4" />
          <span>Gửi Bill qua Zalo / Tải ảnh</span>
        </>
      )}
    </button>
  );
};

