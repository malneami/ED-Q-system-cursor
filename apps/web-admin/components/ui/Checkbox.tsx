import { InputHTMLAttributes } from 'react';

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  indeterminate?: boolean;
}

export function Checkbox({ label, indeterminate, className = '', ...props }: CheckboxProps) {
  return (
    <label className="inline-flex items-center cursor-pointer group">
      <div className="relative">
        <input
          type="checkbox"
          className={`
            w-4 h-4 rounded border-2 cursor-pointer
            border-gray-300 dark:border-gray-600
            text-blue-600 dark:text-blue-500
            focus:ring-2 focus:ring-blue-500 focus:ring-offset-0
            disabled:opacity-50 disabled:cursor-not-allowed
            transition-colors
            ${className}
          `}
          {...props}
          ref={(input) => {
            if (input) {
              input.indeterminate = indeterminate || false;
            }
          }}
        />
      </div>
      {label && (
        <span className="ml-2 text-sm text-gray-700 dark:text-gray-300 select-none">
          {label}
        </span>
      )}
    </label>
  );
}
