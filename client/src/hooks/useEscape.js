import { useEffect } from 'react';

// Closes a popup when Esc is pressed. Pass `blocked` while a request is running so a save
// in progress cannot be cancelled halfway.
export function useEscape(onClose, blocked = false) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !blocked) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, blocked]);
}
