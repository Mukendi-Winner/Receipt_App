import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  type AuthUser,
  clearToken,
  getApiBaseUrl,
  getMe,
  getStoredToken,
  login,
  register,
  saveCompanyToBackend,
  storeToken,
} from '@/lib/api';
import {
  type AppData,
  type Client,
  type Company,
  type Invoice,
  type InvoiceItem,
  createEmptyItem,
  createId,
  defaultCompany,
  emptyClient,
  formatCdf,
  formatUsd,
  invoiceTotalCdf,
  invoiceTotalUsd,
  nextInvoiceNumber,
  statusLabel,
} from '@/lib/invoice-data';
import { printOrShareInvoice } from '@/lib/invoice-pdf';
import { initialData, loadAppData, saveAppData } from '@/lib/storage';

type CompanyDraft = Omit<Company, 'id' | 'createdAt'>;

function getClientPhoneDigits(phone: string) {
  return phone.replace(/^\+243/, '').replace(/\D/g, '').slice(0, 9);
}

function mergeBackendCompany(data: AppData, company: Company): AppData {
  const exists = data.companies.some((item) => item.id === company.id);
  return {
    ...data,
    companies: exists
      ? data.companies.map((item) => (item.id === company.id ? company : item))
      : [...data.companies, company],
    activeCompanyId: company.id,
  };
}

export default function HomeScreen() {
  const theme = useTheme();
  const [data, setData] = useState<AppData>(initialData);
  const [loaded, setLoaded] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [companyDraft, setCompanyDraft] = useState<CompanyDraft>(defaultCompany);
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [client, setClient] = useState<Client>(emptyClient);
  const [items, setItems] = useState<InvoiceItem[]>([createEmptyItem()]);
  const [isPaid, setIsPaid] = useState(false);
  const [notes, setNotes] = useState('Merci pour votre confiance.');
  const [sharingInvoiceId, setSharingInvoiceId] = useState<string | null>(null);

  useEffect(() => {
    async function boot() {
      const stored = await loadAppData();
      const token = await getStoredToken();
      let nextData = stored;

      if (token) {
        try {
          const session = await getMe(token);
          setAuthToken(token);
          setAuthUser(session.user);
          if (session.company) {
            nextData = mergeBackendCompany(stored, session.company);
          }
        } catch {
          await clearToken();
        }
      }

      setData(nextData);
      if (token && nextData.companies.length === 0) {
          setShowCompanyForm(true);
      }
      setLoaded(true);
    }

    boot();
  }, []);

  useEffect(() => {
    if (loaded) {
      saveAppData(data);
    }
  }, [data, loaded]);

  const activeCompany = useMemo(
    () =>
      data.companies.find((company) => company.id === data.activeCompanyId) ??
      data.companies[0],
    [data.activeCompanyId, data.companies]
  );

  const companyInvoices = useMemo(
    () =>
      activeCompany
        ? data.invoices.filter((invoice) => invoice.companyId === activeCompany.id).reverse()
        : [],
    [activeCompany, data.invoices]
  );

  const totals = useMemo(() => {
    const paid = companyInvoices
      .filter((invoice) => invoice.status === 'payee')
      .reduce((sum, invoice) => sum + invoiceTotalCdf(invoice.items), 0);
    const pending = companyInvoices
      .filter((invoice) => invoice.status !== 'payee' && invoice.status !== 'annulee')
      .reduce((sum, invoice) => sum + invoiceTotalCdf(invoice.items), 0);
    return { paid, pending };
  }, [companyInvoices]);

  function resetInvoiceForm(company: Company) {
    setClient(emptyClient);
    setItems([createEmptyItem()]);
    setIsPaid(false);
    setNotes('Merci pour votre confiance.');
    setShowInvoiceForm(true);
    if (company.exchangeRate <= 0) {
      Alert.alert('Taux manquant', 'Ajoute un taux de change valide avant de facturer.');
    }
  }

  function startCompanyEdit(company?: Company) {
    if (company) {
      setEditingCompanyId(company.id);
      setCompanyDraft({
        ownerName: company.ownerName,
        name: company.name,
        address: company.address,
        sector: company.sector,
        rccm: company.rccm,
        taxNumber: company.taxNumber,
        phone: company.phone,
        email: company.email,
        exchangeRate: company.exchangeRate,
        invoicePrefix: company.invoicePrefix,
        logoDataUri: company.logoDataUri,
        stampDataUri: company.stampDataUri,
      });
    } else {
      setEditingCompanyId(null);
      setCompanyDraft(defaultCompany);
    }
    setShowCompanyForm(true);
  }

  async function pickImage(field: 'logoDataUri' | 'stampDataUri') {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.75,
      base64: true,
    });

    if (!result.canceled && result.assets[0]?.base64) {
      const asset = result.assets[0];
      const mimeType = asset.mimeType ?? 'image/jpeg';
      setCompanyDraft((draft) => ({
        ...draft,
        [field]: `data:${mimeType};base64,${asset.base64}`,
      }));
    }
  }

  async function handleAuthenticated(session: { token: string; user: AuthUser }) {
    await storeToken(session.token);
    setAuthToken(session.token);
    setAuthUser(session.user);
    const fresh = await getMe(session.token);
    if (fresh.company) {
      setData((current) => mergeBackendCompany(current, fresh.company as Company));
    } else if (data.companies.length === 0) {
      setShowCompanyForm(true);
    }
  }

  async function handleLogout() {
    await clearToken();
    setAuthToken(null);
    setAuthUser(null);
    setShowCompanyForm(false);
    setShowInvoiceForm(false);
  }

  async function saveCompany() {
    if (!companyDraft.name.trim()) {
      Alert.alert('Entreprise requise', "Ajoute au moins le nom de l'entreprise.");
      return;
    }

    const exchangeRate = Number(companyDraft.exchangeRate) || 1;
    const localCompany: Company = editingCompanyId
      ? {
          ...(data.companies.find((company) => company.id === editingCompanyId) as Company),
          ...companyDraft,
          exchangeRate,
        }
      : {
        ...companyDraft,
        exchangeRate,
        id: createId('company'),
        createdAt: new Date().toISOString(),
      };

    let savedCompany = localCompany;
    if (authToken) {
      try {
        const response = await saveCompanyToBackend(authToken, localCompany);
        savedCompany = response.company;
      } catch (error) {
        Alert.alert(
          'Sync backend',
          "Le profil est garde localement, mais l'envoi au backend a echoue."
        );
      }
    }

    setData((current) => mergeBackendCompany(current, savedCompany));
    setShowCompanyForm(false);
  }

  function updateItem(id: string, patch: Partial<InvoiceItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function saveInvoice() {
    if (!activeCompany) {
      return;
    }
    const phoneDigits = getClientPhoneDigits(client.phone);
    if (!client.name.trim()) {
      Alert.alert('Client requis', 'Ajoute le nom du client.');
      return;
    }
    if (phoneDigits.length !== 9) {
      Alert.alert('Telephone invalide', 'Le numero client doit contenir exactement 9 chiffres apres +243.');
      return;
    }

    const cleanItems = items.filter((item) => item.description.trim());
    if (cleanItems.length === 0) {
      Alert.alert('Articles requis', 'Ajoute au moins une ligne de facture.');
      return;
    }

    const invoice: Invoice = {
      id: createId('invoice'),
      companyId: activeCompany.id,
      number: nextInvoiceNumber(activeCompany, data.invoices),
      client: {
        ...emptyClient,
        name: client.name.trim(),
        phone: `+243${phoneDigits}`,
      },
      items: cleanItems,
      status: isPaid ? 'payee' : 'envoyee',
      format: 'grille',
      exchangeRate: activeCompany.exchangeRate,
      issuedAt: new Date().toISOString().slice(0, 10),
      dueAt: '',
      notes,
    };

    setData((current) => ({ ...current, invoices: [...current.invoices, invoice] }));
    setShowInvoiceForm(false);
  }

  async function shareInvoice(invoice: Invoice) {
    if (!activeCompany) {
      return;
    }
    setSharingInvoiceId(invoice.id);
    try {
      await printOrShareInvoice(activeCompany, invoice);
    } catch (error) {
      Alert.alert('PDF indisponible', "La generation du PDF n'a pas abouti.");
    } finally {
      setSharingInvoiceId(null);
    }
  }

  if (!loaded) {
    return (
      <ThemedView style={styles.loading}>
        <ActivityIndicator />
        <ThemedText>Chargement...</ThemedText>
      </ThemedView>
    );
  }

  if (!authToken || !authUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <KeyboardAvoidingView
      style={[styles.keyboard, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        <SafeAreaView style={styles.safeArea}>
          <ThemedView style={styles.container}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <ThemedText style={styles.eyebrow}>Facturation PME</ThemedText>
                <ThemedText type="subtitle" style={styles.title}>
                  {activeCompany ? activeCompany.name : 'Configurer une entreprise'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Factures en CDF et USD, profils PME, PDF partageable.
                </ThemedText>
              </View>
              <Pressable style={styles.primaryButton} onPress={() => startCompanyEdit()}>
                <ThemedText style={styles.primaryButtonText}>+ PME</ThemedText>
              </Pressable>
            </View>
            <View style={styles.accountRow}>
              <ThemedText type="small" themeColor="textSecondary">
                {authUser.name} - {authUser.email}
              </ThemedText>
              <Pressable style={styles.secondaryButton} onPress={handleLogout}>
                <ThemedText type="smallBold">Deconnexion</ThemedText>
              </Pressable>
            </View>

            {activeCompany && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.switcher}>
                {data.companies.map((company) => (
                  <Pressable
                    key={company.id}
                    onPress={() =>
                      setData((current) => ({ ...current, activeCompanyId: company.id }))
                    }
                    style={[
                      styles.companyPill,
                      company.id === activeCompany.id && styles.companyPillActive,
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={company.id === activeCompany.id && styles.companyPillTextActive}>
                      {company.name}
                    </ThemedText>
                  </Pressable>
                ))}
              </ScrollView>
            )}

            {showCompanyForm || !activeCompany ? (
              <CompanyForm
                draft={companyDraft}
                setDraft={setCompanyDraft}
                onSave={saveCompany}
                onCancel={() => activeCompany && setShowCompanyForm(false)}
                onPickLogo={() => pickImage('logoDataUri')}
                onPickStamp={() => pickImage('stampDataUri')}
                isEditing={Boolean(editingCompanyId)}
              />
            ) : (
              <>
                <View style={styles.statsGrid}>
                  <Stat label="Factures" value={String(companyInvoices.length)} />
                  <Stat label="Encaisse" value={formatCdf(totals.paid)} />
                  <Stat label="A suivre" value={formatCdf(totals.pending)} />
                  <Stat label="Taux USD" value={`1 USD = ${formatCdf(activeCompany.exchangeRate)}`} />
                </View>

                <View style={styles.actionsRow}>
                  <Pressable
                    style={styles.primaryButton}
                    onPress={() => resetInvoiceForm(activeCompany)}>
                    <ThemedText style={styles.primaryButtonText}>Nouvelle facture</ThemedText>
                  </Pressable>
                  <Pressable style={styles.secondaryButton} onPress={() => startCompanyEdit(activeCompany)}>
                    <ThemedText type="smallBold">Reglages PME</ThemedText>
                  </Pressable>
                </View>

                {showInvoiceForm && (
                  <InvoiceForm
                    client={client}
                    setClient={setClient}
                    items={items}
                    updateItem={updateItem}
                    addItem={() => setItems((current) => [...current, createEmptyItem()])}
                    removeItem={(id) =>
                      setItems((current) => current.filter((item) => item.id !== id))
                    }
                    isPaid={isPaid}
                    setIsPaid={setIsPaid}
                    notes={notes}
                    setNotes={setNotes}
                    exchangeRate={activeCompany.exchangeRate}
                    onSave={saveInvoice}
                    onCancel={() => setShowInvoiceForm(false)}
                  />
                )}

                <View style={styles.sectionHeader}>
                  <ThemedText type="smallBold">Factures recentes</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {companyInvoices.length} document(s)
                  </ThemedText>
                </View>

                {companyInvoices.length === 0 ? (
                  <ThemedView type="backgroundElement" style={styles.emptyState}>
                    <ThemedText type="smallBold">Aucune facture pour cette PME.</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      Cree une facture simple ou en grille pour generer le premier PDF.
                    </ThemedText>
                  </ThemedView>
                ) : (
                  companyInvoices.map((invoice) => (
                    <InvoiceCard
                      key={invoice.id}
                      invoice={invoice}
                      isSharing={sharingInvoiceId === invoice.id}
                      onShare={() => shareInvoice(invoice)}
                    />
                  ))
                )}
              </>
            )}
          </ThemedView>
        </SafeAreaView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function AuthScreen({
  onAuthenticated,
}: {
  onAuthenticated: (session: { token: string; user: AuthUser }) => Promise<void>;
}) {
  const theme = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!email.trim() || password.length < 6 || (mode === 'register' && !name.trim())) {
      Alert.alert('Champs requis', 'Complete les informations du compte.');
      return;
    }

    setLoading(true);
    try {
      const session =
        mode === 'register'
          ? await register({ name, email, password })
          : await login({ email, password });
      await onAuthenticated(session);
    } catch (error) {
      Alert.alert('Authentification', error instanceof Error ? error.message : 'Erreur serveur.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.keyboard, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.authContent} keyboardShouldPersistTaps="handled">
        <SafeAreaView style={styles.safeArea}>
          <ThemedView style={styles.container}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <ThemedText style={styles.eyebrow}>Compte PME</ThemedText>
                <ThemedText type="subtitle" style={styles.title}>
                  {mode === 'register' ? 'Creer un compte' : 'Connexion'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Backend: {getApiBaseUrl()}
                </ThemedText>
              </View>
            </View>

            <ThemedView type="backgroundElement" style={styles.panel}>
              {mode === 'register' && (
                <Field label="Nom utilisateur" value={name} onChangeText={setName} />
              )}
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
              />
              <Field
                label="Mot de passe"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />

              <View style={styles.actionsRow}>
                <Pressable style={styles.primaryButton} onPress={submit} disabled={loading}>
                  <ThemedText style={styles.primaryButtonText}>
                    {loading
                      ? 'Connexion...'
                      : mode === 'register'
                        ? "S'inscrire"
                        : 'Se connecter'}
                  </ThemedText>
                </Pressable>
                <Pressable
                  style={styles.secondaryButton}
                  onPress={() => setMode(mode === 'register' ? 'login' : 'register')}>
                  <ThemedText type="smallBold">
                    {mode === 'register' ? 'J ai deja un compte' : 'Creer un compte'}
                  </ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          </ThemedView>
        </SafeAreaView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function CompanyForm({
  draft,
  setDraft,
  onSave,
  onCancel,
  onPickLogo,
  onPickStamp,
  isEditing,
}: {
  draft: CompanyDraft;
  setDraft: React.Dispatch<React.SetStateAction<CompanyDraft>>;
  onSave: () => void;
  onCancel: () => void;
  onPickLogo: () => void;
  onPickStamp: () => void;
  isEditing: boolean;
}) {
  return (
    <ThemedView type="backgroundElement" style={styles.panel}>
      <ThemedText type="smallBold">
        {isEditing ? 'Modifier le profil PME' : 'Enregistrement de la PME'}
      </ThemedText>
      <Field
        label="Createur du compte"
        value={draft.ownerName}
        onChangeText={(ownerName) => setDraft((current) => ({ ...current, ownerName }))}
      />
      <Field
        label="Nom de l'entreprise"
        value={draft.name}
        onChangeText={(name) => setDraft((current) => ({ ...current, name }))}
      />
      <Field
        label="Adresse"
        value={draft.address}
        onChangeText={(address) => setDraft((current) => ({ ...current, address }))}
      />
      <Field
        label="Domaine d'activite"
        value={draft.sector}
        onChangeText={(sector) => setDraft((current) => ({ ...current, sector }))}
      />
      <View style={styles.twoColumns}>
        <Field
          label="RCCM"
          value={draft.rccm}
          onChangeText={(rccm) => setDraft((current) => ({ ...current, rccm }))}
        />
        <Field
          label="Numero impot"
          value={draft.taxNumber}
          onChangeText={(taxNumber) => setDraft((current) => ({ ...current, taxNumber }))}
        />
      </View>
      <View style={styles.twoColumns}>
        <Field
          label="Telephone"
          value={draft.phone}
          onChangeText={(phone) => setDraft((current) => ({ ...current, phone }))}
          keyboardType="phone-pad"
        />
        <Field
          label="Email de l'entreprise"
          value={draft.email}
          onChangeText={(email) => setDraft((current) => ({ ...current, email }))}
          keyboardType="email-address"
        />
      </View>
      <View style={styles.twoColumns}>
        <Field
          label="Taux 1 USD en CDF"
          value={String(draft.exchangeRate)}
          onChangeText={(value) =>
            setDraft((current) => ({ ...current, exchangeRate: Number(value) || 0 }))
          }
          keyboardType="numeric"
        />
        <Field
          label="Prefixe facture"
          value={draft.invoicePrefix}
          onChangeText={(invoicePrefix) =>
            setDraft((current) => ({ ...current, invoicePrefix: invoicePrefix.toUpperCase() }))
          }
        />
      </View>
      <View style={styles.mediaRow}>
        <MediaButton label="Logo" uri={draft.logoDataUri} onPress={onPickLogo} />
        <MediaButton label="Cachet" uri={draft.stampDataUri} onPress={onPickStamp} />
      </View>
      <View style={styles.actionsRow}>
        <Pressable style={styles.primaryButton} onPress={onSave}>
          <ThemedText style={styles.primaryButtonText}>Enregistrer</ThemedText>
        </Pressable>
        {isEditing && (
          <Pressable style={styles.secondaryButton} onPress={onCancel}>
            <ThemedText type="smallBold">Annuler</ThemedText>
          </Pressable>
        )}
      </View>
    </ThemedView>
  );
}

function InvoiceForm({
  client,
  setClient,
  items,
  updateItem,
  addItem,
  removeItem,
  isPaid,
  setIsPaid,
  notes,
  setNotes,
  exchangeRate,
  onSave,
  onCancel,
}: {
  client: Client;
  setClient: React.Dispatch<React.SetStateAction<Client>>;
  items: InvoiceItem[];
  updateItem: (id: string, patch: Partial<InvoiceItem>) => void;
  addItem: () => void;
  removeItem: (id: string) => void;
  isPaid: boolean;
  setIsPaid: (isPaid: boolean) => void;
  notes: string;
  setNotes: (notes: string) => void;
  exchangeRate: number;
  onSave: () => void;
  onCancel: () => void;
}) {
  const totalCdf = invoiceTotalCdf(items);
  const totalUsd = invoiceTotalUsd(items, exchangeRate);

  return (
    <ThemedView type="backgroundElement" style={styles.panel}>
      <ThemedText type="smallBold">Nouvelle facture</ThemedText>
      <Field
        label="Nom du client"
        value={client.name}
        onChangeText={(name) => setClient((current) => ({ ...current, name }))}
      />
      <ClientPhoneField
        value={client.phone}
        onChangePhone={(phone) => setClient((current) => ({ ...current, phone }))}
      />
      <PaidTag isPaid={isPaid} onToggle={() => setIsPaid(!isPaid)} />

      <View style={styles.itemsHeader}>
        <ThemedText type="smallBold">Articles</ThemedText>
        <Pressable style={styles.smallButton} onPress={addItem}>
          <ThemedText type="smallBold">+ Ligne</ThemedText>
        </Pressable>
      </View>

      {items.map((item, index) => (
        <ThemedView key={item.id} style={styles.itemBox}>
          <View style={styles.itemTitleRow}>
            <ThemedText type="smallBold">Ligne {index + 1}</ThemedText>
            {items.length > 1 && (
              <Pressable onPress={() => removeItem(item.id)}>
                <ThemedText type="smallBold" style={styles.dangerText}>
                  Retirer
                </ThemedText>
              </Pressable>
            )}
          </View>
          <Field
            label="Description"
            value={item.description}
            onChangeText={(description) => updateItem(item.id, { description })}
          />
          <View style={styles.threeColumns}>
            <Field
              label="Qte"
              value={String(item.quantity)}
              onChangeText={(value) => updateItem(item.id, { quantity: Number(value) || 0 })}
              keyboardType="numeric"
            />
            <Field
              label="Unite"
              value={item.unit}
              onChangeText={(unit) => updateItem(item.id, { unit })}
            />
            <Field
              label="Prix CDF"
              value={String(item.unitPriceCdf)}
              onChangeText={(value) => updateItem(item.id, { unitPriceCdf: Number(value) || 0 })}
              keyboardType="numeric"
            />
          </View>
        </ThemedView>
      ))}

      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <View style={styles.totalPreview}>
        <ThemedText type="smallBold">Total: {formatCdf(totalCdf)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Equivalent: {formatUsd(totalUsd)}
        </ThemedText>
      </View>
      <View style={styles.actionsRow}>
        <Pressable style={styles.primaryButton} onPress={onSave}>
          <ThemedText style={styles.primaryButtonText}>Creer la facture</ThemedText>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={onCancel}>
          <ThemedText type="smallBold">Annuler</ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

function InvoiceCard({
  invoice,
  isSharing,
  onShare,
}: {
  invoice: Invoice;
  isSharing: boolean;
  onShare: () => void;
}) {
  const totalCdf = invoiceTotalCdf(invoice.items);
  const totalUsd = invoiceTotalUsd(invoice.items, invoice.exchangeRate);

  return (
    <ThemedView type="backgroundElement" style={styles.invoiceCard}>
      <View style={styles.invoiceTop}>
        <View>
          <ThemedText type="smallBold">{invoice.number}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {invoice.client.companyName || invoice.client.name} - {invoice.issuedAt}
          </ThemedText>
        </View>
        <View style={styles.statusBadge}>
          <ThemedText type="code">{statusLabel(invoice.status)}</ThemedText>
        </View>
      </View>
      <View style={styles.invoiceTotals}>
        <ThemedText type="smallBold">{formatCdf(totalCdf)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {formatUsd(totalUsd)}
        </ThemedText>
      </View>
      {invoice.format === 'grille' && (
        <View style={styles.gridPreview}>
          {invoice.items.slice(0, 3).map((item) => (
            <View key={item.id} style={styles.gridRow}>
              <ThemedText type="small" style={styles.gridDescription}>
                {item.description}
              </ThemedText>
              <ThemedText type="small">
                {item.quantity} {item.unit}
              </ThemedText>
              <ThemedText type="smallBold">{formatCdf(item.quantity * item.unitPriceCdf)}</ThemedText>
            </View>
          ))}
        </View>
      )}
      <Pressable style={styles.secondaryButton} onPress={onShare} disabled={isSharing}>
        <ThemedText type="smallBold">{isSharing ? 'Preparation...' : 'Generer / partager PDF'}</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <ThemedView type="backgroundElement" style={styles.stat}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </ThemedView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  keyboardType,
  multiline,
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'numeric' | 'email-address' | 'phone-pad';
  multiline?: boolean;
  secureTextEntry?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="code">{label}</ThemedText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        placeholderTextColor="#7b8582"
        style={[
          styles.input,
          multiline && styles.textArea,
          { color: theme.text, borderColor: theme.backgroundSelected },
        ]}
      />
    </View>
  );
}

function ClientPhoneField({
  value,
  onChangePhone,
}: {
  value: string;
  onChangePhone: (phone: string) => void;
}) {
  const theme = useTheme();
  const digits = getClientPhoneDigits(value);

  return (
    <View style={styles.field}>
      <ThemedText type="code">Telephone du client</ThemedText>
      <View style={[styles.phoneInputRow, { borderColor: theme.backgroundSelected }]}>
        <View style={styles.countryCodeBox}>
          <ThemedText type="smallBold">+243</ThemedText>
        </View>
        <TextInput
          value={digits}
          onChangeText={(text) => onChangePhone(`+243${text.replace(/\D/g, '').slice(0, 9)}`)}
          keyboardType="number-pad"
          maxLength={9}
          placeholder="999999999"
          placeholderTextColor="#7b8582"
          style={[styles.phoneInput, { color: theme.text }]}
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {digits.length}/9 chiffres
      </ThemedText>
    </View>
  );
}

function PaidTag({ isPaid, onToggle }: { isPaid: boolean; onToggle: () => void }) {
  return (
    <View style={styles.field}>
      <ThemedText type="code">Paiement</ThemedText>
      <Pressable
        onPress={onToggle}
        style={[styles.paidTag, isPaid && styles.paidTagActive]}>
        <View style={[styles.checkbox, isPaid && styles.checkboxActive]} />
        <ThemedText type="smallBold" style={isPaid && styles.paidTagTextActive}>
          Paye
        </ThemedText>
      </Pressable>
    </View>
  );
}

function MediaButton({ label, uri, onPress }: { label: string; uri?: string; onPress: () => void }) {
  return (
    <Pressable style={styles.mediaButton} onPress={onPress}>
      {uri ? <Image source={{ uri }} style={styles.mediaImage} /> : <ThemedText type="smallBold">+</ThemedText>}
      <ThemedText type="small">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    paddingBottom: BottomTabInset + Spacing.four,
  },
  authContent: {
    flexGrow: 1,
    justifyContent: 'center',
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
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerText: {
    flex: 1,
    gap: Spacing.one,
  },
  accountRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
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
  switcher: {
    marginHorizontal: -Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  companyPill: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 8,
    backgroundColor: '#e8efec',
    marginRight: Spacing.two,
  },
  companyPillActive: {
    backgroundColor: '#183d36',
  },
  companyPillTextActive: {
    color: '#ffffff',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  stat: {
    flexGrow: 1,
    flexBasis: '47%',
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    alignItems: 'center',
  },
  primaryButton: {
    backgroundColor: '#183d36',
    borderWidth: 1,
    borderColor: '#183d36',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 1,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontWeight: '800',
  },
  secondaryButton: {
    backgroundColor: '#e8efec',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallButton: {
    backgroundColor: '#e8efec',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: 8,
  },
  panel: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 8,
  },
  field: {
    flex: 1,
    gap: Spacing.one,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  textArea: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  phoneInputRow: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  countryCodeBox: {
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e8efec',
  },
  phoneInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  paidTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#e8efec',
  },
  paidTagActive: {
    backgroundColor: '#183d36',
  },
  paidTagTextActive: {
    color: '#ffffff',
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#183d36',
    backgroundColor: '#ffffff',
  },
  checkboxActive: {
    borderColor: '#ffffff',
    backgroundColor: '#7fd1ad',
  },
  twoColumns: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  threeColumns: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  mediaRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  mediaButton: {
    minHeight: 92,
    flex: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#97a7a1',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    overflow: 'hidden',
  },
  mediaImage: {
    width: '100%',
    height: 62,
    resizeMode: 'contain',
  },
  itemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemBox: {
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: 8,
  },
  itemTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dangerText: {
    color: '#b84040',
  },
  totalPreview: {
    padding: Spacing.three,
    backgroundColor: '#e8efec',
    borderRadius: 8,
    gap: Spacing.one,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyState: {
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: 8,
  },
  invoiceCard: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 8,
  },
  invoiceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  statusBadge: {
    backgroundColor: '#d7ebe2',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  invoiceTotals: {
    gap: Spacing.one,
  },
  gridPreview: {
    borderWidth: 1,
    borderColor: '#cbd8d3',
    borderRadius: 8,
    overflow: 'hidden',
  },
  gridRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'space-between',
    padding: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#cbd8d3',
  },
  gridDescription: {
    flex: 1,
  },
});
