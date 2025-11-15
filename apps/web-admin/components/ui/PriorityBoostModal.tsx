import { useState } from 'react';
import { Button } from '../Button';
import { Input } from '../Input';

interface PriorityBoostModalProps {
  isOpen: boolean;
  patientToken: string;
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
}

export function PriorityBoostModal({
  isOpen,
  patientToken,
  onConfirm,
  onCancel,
}: PriorityBoostModalProps) {
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (!reason.trim() || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirm(reason);
      setReason('');
    } catch (error) {
      // Error handled by parent
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    setReason('');
    onCancel();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boost-modal-title"
    >
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm" 
        onClick={handleCancel}
        aria-hidden="true"
      />
      
      <div className="relative bg-white dark:bg-gray-800 rounded-lg shadow-2xl max-w-md w-full p-6 animate-slide-up">
        <div className="flex items-start space-x-3 mb-4">
          <div className="flex-shrink-0 w-10 h-10 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
            <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="flex-1">
            <h3 id="boost-modal-title" className="text-lg font-semibold text-gray-900 dark:text-white">
              Priority Boost
            </h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Patient <span className="font-semibold">{patientToken}</span>
            </p>
          </div>
          <button
            onClick={handleCancel}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mb-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md">
          <p className="text-sm text-yellow-800 dark:text-yellow-200">
            <span className="font-semibold">Impact:</span> This patient will move to the front of the queue within their CTAS level.
          </p>
        </div>

        <div className="mb-6">
          <label htmlFor="boost-reason" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Reason for Priority Boost <span className="text-red-500">*</span>
          </label>
          <Input
            id="boost-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Clinical deterioration, family emergency..."
            required
            disabled={isSubmitting}
            className="w-full"
          />
          {!reason.trim() && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Please provide a reason for auditing purposes
            </p>
          )}
        </div>

        <div className="flex space-x-3">
          <Button
            onClick={handleCancel}
            variant="secondary"
            className="flex-1"
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            variant="primary"
            className="flex-1"
            loading={isSubmitting}
            disabled={!reason.trim() || isSubmitting}
          >
            🔥 Boost Priority
          </Button>
        </div>
      </div>
    </div>
  );
}
