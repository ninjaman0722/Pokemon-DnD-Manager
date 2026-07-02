import { useEffect, useState } from 'react';
import { subscribeToDocument } from '../firebase/db';

export function useFirebaseSync<T>(collectionName: string, documentId: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);

  useEffect(() => {
    if (!documentId) return;

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeToDocument(
      collectionName,
      documentId,
      (newData) => {
        setData(newData as T);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [collectionName, documentId]);

  return { data, loading, error };
}
