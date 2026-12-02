import React from 'react';
import { LogIn, X } from 'lucide-react';
import { useModalFocus } from '../hooks/useModalFocus';
import { AuthPanel } from './AuthPanel';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, theme }) => {
  const modalRef = useModalFocus<HTMLDivElement>(isOpen, onClose);

  if (!isOpen) return null;

  const dark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className={`w-full max-w-md rounded-hero border p-5 shadow-2xl outline-none sm:p-6 ${
          dark ? 'border-neutral-800 bg-[#101116] text-neutral-100' : 'border-neutral-200 bg-white text-neutral-900'
        }`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-amber-500">
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span className="text-sm font-black uppercase tracking-[0.16em]">CyberKiwi account</span>
            </div>
            <h2 id="auth-modal-title" className="font-display text-2xl font-black tracking-tight">
              Sign in to CyberKiwi
            </h2>
            <p className={`mt-1 text-sm ${dark ? 'text-neutral-400' : 'text-neutral-600'}`}>
              Access your account from the main feed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className={`rounded-control border p-2 transition-colors ${
              dark
                ? 'border-neutral-700 text-neutral-300 hover:border-neutral-500 hover:text-white'
                : 'border-neutral-300 text-neutral-600 hover:border-neutral-500 hover:text-neutral-900'
            }`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <AuthPanel theme={theme} />
      </div>
    </div>
  );
};
