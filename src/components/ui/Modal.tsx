import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = 'md',
}) => {
  const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;
  const controls = useDragControls();
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const maxWClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
  }[maxWidth];

  const content = (
    <AnimatePresence>
      {isOpen && (
        <div className="app-sheet fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
          />

          <motion.div
            initial={{ opacity: 0, y: 60, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 60, scale: 0.98 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            role="dialog" aria-modal="true" aria-label={title || 'Chi tiết'}
            drag="y" dragControls={controls} dragListener={!mobile}
            dragConstraints={{ top: 0 }}
            dragElastic={0.2}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120) onClose();
            }}
            className={`relative w-full ${maxWClass} bg-white rounded-t-[2rem] sm:rounded-2xl shadow-2xl p-5 sm:p-6 overflow-hidden z-10 max-h-[90dvh] sm:max-h-[92dvh] overflow-y-auto`}
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 1rem))' }}
          >
            {/* Mobile Drag Down Bar Handle */}
            <div onPointerDown={e => controls.start(e)} className="touch-none w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-3 sm:hidden cursor-grab active:cursor-grabbing" />

            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <h3 className="text-base sm:text-lg font-bold text-gray-900">{title}</h3>
              <button
                type="button" onClick={onClose}
                className="text-gray-400 hover:text-gray-600 p-2 rounded-xl hover:bg-gray-100 transition tap-bounce min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
  return mobile
    ? createPortal(content, document.body) : content;
};
