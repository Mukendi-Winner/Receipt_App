import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AppData } from './invoice-data';

const STORAGE_KEY = 'facture_pme_mvp_data_v1';

export const initialData: AppData = {
  companies: [],
  invoices: [],
};

export async function loadAppData(): Promise<AppData> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return initialData;
  }

  try {
    const parsed = JSON.parse(raw) as AppData;
    return {
      companies: parsed.companies ?? [],
      invoices: parsed.invoices ?? [],
      activeCompanyId: parsed.activeCompanyId,
    };
  } catch {
    return initialData;
  }
}

export async function saveAppData(data: AppData) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
