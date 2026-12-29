import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

// متل useState بس القيمة بتضل محفوظة بعد إغلاق التطبيق
export function usePersistedState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((saved) => {
        if (saved !== null) setValue(JSON.parse(saved));
        setReady(true);
      })
      .catch(() => {}); // إذا فشلت القراءة ما منكتب فوق المحفوظ
  }, [key]);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
  }, [key, value, ready]);

  return [value, setValue, ready] as const;
}
