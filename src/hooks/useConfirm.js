import { useCallback, useState } from 'react';

export function useConfirm() {
  const [dialog, setDialog] = useState(null);

  const confirm = useCallback(({ title, message, confirmLabel = 'Confirm', danger = false }) => {
    return new Promise((resolve) => {
      setDialog({
        title,
        message,
        confirmLabel,
        danger,
        onConfirm: () => {
          setDialog(null);
          resolve(true);
        },
        onCancel: () => {
          setDialog(null);
          resolve(false);
        },
      });
    });
  }, []);

  return { dialog, confirm };
}
