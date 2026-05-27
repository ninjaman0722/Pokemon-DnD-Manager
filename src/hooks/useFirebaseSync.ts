import { useEffect, useState } from 'react';
import { subscribeToDocument } from '../firebase/db';

export function useFirebaseSync<T>(collectionName: string, documentId: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!documentId) return;

    setLoading(true);
    const unsubscribe = subscribeToDocument(collectionName, documentId, (newData) => {
      setData(newData as T);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [collectionName, documentId]);

  return { data, loading };
}
