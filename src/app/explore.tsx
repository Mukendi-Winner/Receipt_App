import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import type { AppData } from '@/lib/invoice-data';
import { initialData, loadAppData } from '@/lib/storage';

export default function ProfileScreen() {
  const [data, setData] = useState<AppData>(initialData);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadAppData()
      .then(setData)
      .finally(() => setLoaded(true));
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAppData().then(setData);
    }, [])
  );

  const company = useMemo(
    () =>
      data.companies.find((item) => item.id === data.activeCompanyId) ??
      data.companies[0],
    [data.activeCompanyId, data.companies]
  );

  if (!loaded) {
    return (
      <ThemedView style={styles.loading}>
        <ActivityIndicator />
        <ThemedText>Chargement...</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.container}>
          <View style={styles.header}>
            <ThemedText style={styles.eyebrow}>Profil</ThemedText>
            <ThemedText type="subtitle" style={styles.title}>
              {company?.name || 'Entreprise'}
            </ThemedText>
          </View>

          {company ? (
            <ThemedView type="backgroundElement" style={styles.card}>
              <InfoRow label="Nom" value={company.name} />
              <InfoRow label="Numero" value={company.phone || '-'} />
              <InfoRow label="Secteur" value={company.sector || '-'} />
              <InfoRow label="Email" value={company.email || '-'} />
            </ThemedView>
          ) : (
            <ThemedView type="backgroundElement" style={styles.card}>
              <ThemedText type="smallBold">Aucune entreprise configuree.</ThemedText>
            </ThemedView>
          )}
        </ThemedView>
      </SafeAreaView>
    </ScrollView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <ThemedText type="code" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    paddingBottom: BottomTabInset + Spacing.four,
  },
  safeArea: {
    width: '100%',
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
    padding: Spacing.three,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  header: {
    gap: Spacing.one,
  },
  eyebrow: {
    color: '#1a6b59',
    fontWeight: '800',
    textTransform: 'uppercase',
    fontSize: 12,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
  },
  card: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 8,
  },
  infoRow: {
    gap: Spacing.one,
  },
});
