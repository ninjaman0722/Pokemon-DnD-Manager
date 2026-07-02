import { useEffect, useState } from 'react';
import { subscribeToCollection } from '../firebase/db';
import { collection, query, orderBy, where } from 'firebase/firestore';
import { db } from '../firebase/config';

export function useFirebaseCollection<T>(collectionName: string, orderByField?: string, filter?: { field: string, operator: any, value: any }) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);

  useEffect(() => {
    if (!db) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    let q = query(collection(db, collectionName));
    
    // In Firestore you usually filter then order, or order by the filtered field.
    // For simplicity of this hook, we'll do filter and order. Note: this might require composite indexes.
    if (filter && orderByField) {
      q = query(collection(db, collectionName), where(filter.field, filter.operator, filter.value), orderBy(orderByField));
    } else if (filter) {
      q = query(collection(db, collectionName), where(filter.field, filter.operator, filter.value));
    } else if (orderByField) {
      q = query(collection(db, collectionName), orderBy(orderByField));
    }
    
    const unsubscribe = subscribeToCollection(
      collectionName, 
      (newData) => {
        setData(newData as T[]);
        setLoading(false);
      }, 
      q,
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [collectionName, orderByField, filter?.field, filter?.operator, filter?.value]); // include filter dependencies

  return { data, loading, error };
}
