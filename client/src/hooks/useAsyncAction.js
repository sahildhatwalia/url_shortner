import { useCallback, useState } from 'react';

export default function useAsyncAction(initialError = '') {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  const run = useCallback(async (action) => {
    setError('');
    setBusy(true);
    try {
      return await action();
    } catch (err) {
      setError(err.message || 'Something went wrong');
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, error, setError, run };
}
