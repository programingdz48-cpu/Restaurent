import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, X, Info } from 'lucide-react';

const iconMap = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info
};

const colorMap = {
  success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  error: 'bg-rose-50 border-rose-200 text-rose-800',
  info: 'bg-blue-50 border-blue-200 text-blue-800'
};

const iconColorMap = {
  success: 'text-emerald-500',
  error: 'text-rose-500',
  info: 'text-blue-500'
};

export const Toast = ({ toasts, removeToast }) => {
  return (
    <div className="fixed top-4 right-4 rtl:right-auto rtl:left-4 z-[100] space-y-2 max-w-sm w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon = iconMap[toast.type] || Info;
          return (
            <ToastItem key={toast.id} toast={toast} Icon={Icon} removeToast={removeToast} />
          );
        })}
      </AnimatePresence>
    </div>
  );
};

const ToastItem = ({ toast, Icon, removeToast }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      removeToast(toast.id);
    }, toast.duration || 2500);
    return () => clearTimeout(timer);
  }, [toast.id, toast.duration, removeToast]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 60, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 60, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={`pointer-events-auto flex items-center gap-3 p-3.5 rounded-2xl border shadow-lg backdrop-blur-sm ${colorMap[toast.type] || colorMap.info}`}
    >
      <Icon className={`w-5 h-5 flex-shrink-0 ${iconColorMap[toast.type] || iconColorMap.info}`} />
      <span className="text-xs font-bold flex-1">{toast.message}</span>
      <button
        onClick={() => removeToast(toast.id)}
        className="p-0.5 rounded-lg hover:bg-black/5 transition-colors"
      >
        <X className="w-3.5 h-3.5 opacity-50" />
      </button>
    </motion.div>
  );
};
