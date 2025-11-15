import { useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';

export interface KeyboardShortcut {
  key: string;
  description: string;
  category: 'navigation' | 'search' | 'help' | 'actions';
  action: () => void;
  preventDefault?: boolean;
}

interface UseKeyboardShortcutsOptions {
  enabled?: boolean;
  shortcuts?: KeyboardShortcut[];
}

export function useKeyboardShortcuts(options: UseKeyboardShortcutsOptions = {}) {
  const { enabled = true, shortcuts = [] } = options;
  const router = useRouter();

  const handleKeyPress = useCallback(
    (event: KeyboardEvent) => {
      if (!enabled) return;

      const target = event.target as HTMLElement;
      const isInputField = 
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if (isInputField && event.key !== 'Escape') {
        return;
      }

      const matchedShortcut = shortcuts.find(
        (shortcut) => shortcut.key.toLowerCase() === event.key.toLowerCase()
      );

      if (matchedShortcut) {
        if (matchedShortcut.preventDefault !== false) {
          event.preventDefault();
        }
        matchedShortcut.action();
      }
    },
    [enabled, shortcuts]
  );

  useEffect(() => {
    if (!enabled) return;

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [enabled, handleKeyPress]);

  return { shortcuts };
}

export function getDefaultShortcuts(
  router: any,
  onHelpOpen?: () => void,
  onSearchFocus?: () => void
): KeyboardShortcut[] {
  return [
    {
      key: 't',
      description: 'Go to Triage',
      category: 'navigation',
      action: () => router.push('/triage'),
    },
    {
      key: 'f',
      description: 'Go to Flow Board',
      category: 'navigation',
      action: () => router.push('/flow'),
    },
    {
      key: 'r',
      description: 'Go to Registration',
      category: 'navigation',
      action: () => router.push('/registration'),
    },
    {
      key: 'd',
      description: 'Go to Dashboard',
      category: 'navigation',
      action: () => router.push('/'),
    },
    {
      key: '/',
      description: 'Focus search',
      category: 'search',
      action: () => {
        if (onSearchFocus) {
          onSearchFocus();
        }
      },
    },
    {
      key: '?',
      description: 'Show keyboard shortcuts',
      category: 'help',
      action: () => {
        if (onHelpOpen) {
          onHelpOpen();
        }
      },
    },
  ];
}
