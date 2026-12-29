import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlansSheet } from '../../components/PlansSheet';
import { ServiceBadge } from '../../components/ServiceBadge';
import { AppIcon } from '../../components/ui/AppIcon';
import { Button } from '../../components/ui/Button';
import { CollapsibleSection } from '../../components/ui/CollapsibleSection';
import { DateField } from '../../components/ui/DateField';
import { FormField } from '../../components/ui/FormField';
import { FrostedSurface } from '../../components/ui/FrostedSurface';
import { RollingNumber } from '../../components/ui/RollingNumber';
import { HairlineDivider } from '../../components/ui/Surface';
import { usePwaInstall } from '../../context/PwaInstallContext';
import { useToast } from '../../context/ToastContext';
import { CATEGORIES, CATEGORY_LIST } from '../../data/categories';
import { QUICK_CURRENCIES } from '../../data/currencies';
import { SERVICE_TEMPLATES } from '../../data/templates';
import { getInstallPromptCopy } from '../../lib/appMode';
import { canAddActiveSubscription, LIMIT_REACHED_MESSAGE } from '../../lib/entitlements';
import { goBackOr } from '../../lib/navigation';
import { sanitizeBillingUrl } from '../../lib/notificationPlan';
import {
  addCycle,
  addDaysToDateString,
  convertCurrency,
  formatCurrency,
  formatCycleLabel,
  getTodayLocalDateString,
  isValidDateString,
  normalizeToMonthly,
  normalizeToYearly,
  parseAmountInput,
} from '../../lib/money';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  SWITCH_THUMB,
  TABULAR_NUMS,
  useTheme,
} from '../../theme/theme';
import type {
  BillingCycleUnit,
  CategoryId,
  CurrencyCode,
  ServiceTemplate,
} from '../../types/subscription';

const COLOR_SWATCHES = [
  '#059669',
  '#E50914',
  '#1DB954',
  '#2563EB',
  '#D97706',
  '#DC2626',
  '#0F766E',
  '#5E5C56',
  '#141413',
];

interface FieldErrors {
  name?: string;
  amount?: string;
  nextBillingDate?: string;
  trialEndsAt?: string;
}

export default function AddEditSubscriptionScreen() {
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const { isBrowserDemo, openInstallModal } = usePwaInstall();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const paymentMethods = useSubscriptionStore((s) => s.paymentMethods);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const addSubscription = useSubscriptionStore((s) => s.addSubscription);
  const updateSubscription = useSubscriptionStore((s) => s.updateSubscription);

  const existing = useMemo(
    () => (id ? subscriptions.find((s) => s.id === id) : undefined),
    [id, subscriptions]
  );

  const today = getTodayLocalDateString();
  const [step, setStep] = useState<'pick' | 'form'>(existing ? 'form' : 'pick');
  const effectiveStep = existing ? 'form' : step;
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateCategory, setTemplateCategory] = useState<CategoryId | 'all'>(
    'all'
  );
  const [proModalVisible, setProModalVisible] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const [templateId, setTemplateId] = useState<string | undefined>(
    existing?.templateId
  );
  const [name, setName] = useState(existing?.name ?? '');
  const [amountStr, setAmountStr] = useState(
    existing ? String(existing.amount) : ''
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    existing?.currency ?? homeCurrency
  );
  const [cycleUnit, setCycleUnit] = useState<BillingCycleUnit>(
    existing?.cycleUnit ?? 'month'
  );
  const [cycleCountStr, setCycleCountStr] = useState(
    String(existing?.cycleCount ?? 1)
  );
  const [nextBillingDate, setNextBillingDate] = useState(
    existing?.nextBillingDate ?? addCycle(today, 'month', 1)
  );
  const [categoryId, setCategoryId] = useState<CategoryId>(
    existing?.categoryId ?? 'other'
  );
  const [paymentMethod, setPaymentMethod] = useState(
    existing?.paymentMethod ?? paymentMethods[0] ?? 'Visa'
  );
  const [reminderDaysBefore, setReminderDaysBefore] = useState(
    existing?.reminderDaysBefore ?? 3
  );
  const [isTrial, setIsTrial] = useState(existing?.isTrial ?? false);
  const [trialEndsAt, setTrialEndsAt] = useState(
    existing?.trialEndsAt ?? addDaysToDateString(today, 7)
  );
  const [color, setColor] = useState(existing?.color ?? '#059669');
  const [iconText, setIconText] = useState(existing?.iconText ?? '');
  const [cancelUrl, setCancelUrl] = useState(existing?.cancelUrl);
  const [cancelSteps, setCancelSteps] = useState(existing?.cancelSteps);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [shakeSeq, setShakeSeq] = useState(0);
  const [showMoreDetails, setShowMoreDetails] = useState(
    Boolean(
      existing &&
        (existing.notes ||
          existing.cycleCount > 1 ||
          existing.reminderDaysBefore !== 3)
    )
  );

  const nameInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const amountInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const syncedExistingIdRef = useRef<string | null>(existing?.id ?? null);
  const savingRef = useRef(false);

  useEffect(() => {
    savingRef.current = false;
  }, [existing?.id, step]);

  // When deep-linking / reloading `/app/add?id=...`, Zustand rehydrates async
  // after mount; populate form fields once the matching subscription arrives.
  useEffect(() => {
    if (!existing || syncedExistingIdRef.current === existing.id) return;
    syncedExistingIdRef.current = existing.id;
    setTemplateId(existing.templateId);
    setName(existing.name);
    setAmountStr(String(existing.amount));
    setCurrency(existing.currency);
    setCycleUnit(existing.cycleUnit);
    setCycleCountStr(String(existing.cycleCount));
    setNextBillingDate(existing.nextBillingDate);
    setCategoryId(existing.categoryId);
    setPaymentMethod(existing.paymentMethod);
    setReminderDaysBefore(existing.reminderDaysBefore);
    setIsTrial(existing.isTrial);
    setTrialEndsAt(existing.trialEndsAt ?? addDaysToDateString(today, 7));
    setColor(existing.color);
    setIconText(existing.iconText);
    setCancelUrl(existing.cancelUrl);
    setCancelSteps(existing.cancelSteps);
    setNotes(existing.notes ?? '');
    setFieldErrors({});
    setStep('form');
    setShowMoreDetails(
      Boolean(
        existing.notes ||
          existing.cycleCount > 1 ||
          existing.reminderDaysBefore !== 3
      )
    );
  }, [existing, today]);

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return SERVICE_TEMPLATES.filter((t) => {
      if (templateCategory !== 'all' && t.categoryId !== templateCategory) {
        return false;
      }
      if (!q) return true;
      return t.name.toLowerCase().includes(q);
    });
  }, [templateSearch, templateCategory]);

  const applyTemplate = (tpl: ServiceTemplate) => {
    setTemplateId(tpl.id);
    setName(tpl.name);
    setAmountStr(String(tpl.defaultAmount));
    setCurrency(tpl.defaultCurrency);
    setCycleUnit(tpl.defaultCycleUnit);
    setCycleCountStr(String(tpl.defaultCycleCount));
    setNextBillingDate(
      addCycle(today, tpl.defaultCycleUnit, tpl.defaultCycleCount)
    );
    setCategoryId(tpl.categoryId);
    setColor(tpl.color);
    setIconText(tpl.monogram);
    setCancelUrl(tpl.cancelUrl);
    setCancelSteps(tpl.cancelSteps);
    setFieldErrors({});
    setStep('form');
  };

  const handleSave = () => {
    const cleanName = name.trim();
    const parsedAmount = parseAmountInput(amountStr);
    const parsedCount = Math.max(1, Number.parseInt(cycleCountStr, 10) || 1);

    const nextErrors: FieldErrors = {};
    if (!cleanName) {
      nextErrors.name = 'Enter a service name.';
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      nextErrors.amount = 'Enter a valid price amount.';
    }
    if (!isValidDateString(nextBillingDate)) {
      nextErrors.nextBillingDate = 'Choose the next billing date.';
    }
    if (isTrial && !isValidDateString(trialEndsAt)) {
      nextErrors.trialEndsAt = 'Choose the day the trial ends.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setShakeSeq((prev) => prev + 1);
      if (nextErrors.name) {
        nameInputRef.current?.focus();
      } else if (nextErrors.amount) {
        amountInputRef.current?.focus();
      }
      return;
    }

    if (savingRef.current) return;
    setFieldErrors({});

    // In Browser Demo Mode, prompt visitors to install the real app when they
    // try to save a subscription so renewal notifications actually reach them.
    if (isBrowserDemo) {
      openInstallModal(
        getInstallPromptCopy({
          serviceName: cleanName,
          leadDays: reminderDaysBefore,
        })
      );
      return;
    }

    const safeCancelUrl = sanitizeBillingUrl(cancelUrl) ?? undefined;

    if (existing) {
      savingRef.current = true;
      updateSubscription(existing.id, {
        templateId,
        name: cleanName,
        amount: parsedAmount,
        currency,
        cycleUnit,
        cycleCount: parsedCount,
        nextBillingDate,
        categoryId,
        paymentMethod,
        reminderDaysBefore,
        isTrial,
        trialEndsAt: isTrial ? trialEndsAt : undefined,
        color,
        iconText: iconText || cleanName.slice(0, 2).toUpperCase(),
        cancelUrl: safeCancelUrl,
        cancelSteps,
        notes,
      });
      goBackOr();
      showToast({
        message: `Updated ${cleanName}`,
        detail: `${formatCurrency(parsedAmount, currency)} · ${formatCycleLabel(cycleUnit, parsedCount)}`,
        tone: 'success',
      });
      return;
    }

    const activeCount = subscriptions.filter(
      (s) => s.status === 'active'
    ).length;
    if (!canAddActiveSubscription(activeCount, entitlement)) {
      setProModalVisible(true);
      return;
    }

    savingRef.current = true;
    addSubscription({
      templateId,
      name: cleanName,
      amount: parsedAmount,
      currency,
      cycleUnit,
      cycleCount: parsedCount,
      nextBillingDate,
      categoryId,
      paymentMethod,
      reminderDaysBefore,
      isTrial,
      trialEndsAt: isTrial ? trialEndsAt : undefined,
      color,
      iconText: iconText || cleanName.slice(0, 2).toUpperCase(),
      cancelUrl: safeCancelUrl,
      cancelSteps,
      notes,
    });
    goBackOr();
    showToast({
      message: `Added ${cleanName}`,
      detail: `${formatCurrency(parsedAmount, currency)} · ${formatCycleLabel(cycleUnit, parsedCount)}`,
      tone: 'success',
    });
  };

  const liveCostPreview = useMemo(() => {
    const raw = parseAmountInput(amountStr);
    const parsedAmount = Number.isFinite(raw) && raw > 0 ? raw : 0;
    const count = Math.max(1, Number.parseInt(cycleCountStr, 10) || 1);
    const inHome = convertCurrency(parsedAmount, currency, homeCurrency);
    return {
      monthly: normalizeToMonthly(inHome, cycleUnit, count),
      yearly: normalizeToYearly(inHome, cycleUnit, count),
    };
  }, [amountStr, currency, homeCurrency, cycleUnit, cycleCountStr]);

  const moreSummary = `${CATEGORIES[categoryId].label} · ${paymentMethod} · ${reminderDaysBefore}d alert`;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <FrostedSurface
        variant="bar"
        borderEdges="bottom"
        style={styles.headerBar}
      >
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => {
              if (!existing && effectiveStep === 'form') {
                setStep('pick');
              } else {
                goBackOr();
              }
            }}
            hitSlop={6}
            style={({ pressed }) => [
              styles.headerBackBtn,
              { opacity: pressed ? 0.45 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              !existing && effectiveStep === 'form'
                ? 'Back to templates'
                : 'Cancel'
            }
          >
            {!existing && effectiveStep === 'form' ? (
              <AppIcon name="chevron-back" size={24} color={colors.accent} />
            ) : null}
            <Text style={[styles.headerActionText, { color: colors.accent }]}>
              {!existing && effectiveStep === 'form' ? 'Templates' : 'Cancel'}
            </Text>
          </Pressable>

          <Text
            accessibilityRole="header"
            style={[
              styles.headerTitle,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
            numberOfLines={1}
          >
            {existing
              ? `Edit ${existing.name}`
              : effectiveStep === 'pick'
              ? 'Add subscription'
              : 'Plan details'}
          </Text>

          {effectiveStep === 'form' ? (
            <Button label="Save" size="sm" variant="accent" onPress={handleSave} />
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>
      </FrostedSurface>

      {effectiveStep === 'pick' ? (
        <ScrollView
          contentContainerStyle={styles.pickContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.stepIndicatorRow}>
            <Text
              style={[
                styles.stepIndicatorText,
                { color: colors.textMuted, fontFamily: FONT_NUMERIC },
              ]}
            >
              Pick a service
            </Text>
          </View>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <AppIcon name="search" size={15} color={colors.textMuted} />
            <TextInput
              value={templateSearch}
              onChangeText={setTemplateSearch}
              placeholder={`Search ${SERVICE_TEMPLATES.length} services`}
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Search service templates"
              style={[styles.searchInput, { color: colors.text }]}
            />
            {templateSearch ? (
              <Pressable
                onPress={() => setTemplateSearch('')}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={styles.clearBtn}
              >
                <AppIcon name="close" size={14} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {/* Horizontal Category Pills for fast discovery across 60+ services */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tplCatScroll}
            contentContainerStyle={styles.tplCatContent}
          >
            <Pressable
              onPress={() => setTemplateCategory('all')}
              hitSlop={{ top: 5, bottom: 5 }}
              accessibilityRole="button"
              accessibilityState={{ selected: templateCategory === 'all' }}
              style={[
                styles.tplCatChip,
                {
                  backgroundColor:
                    templateCategory === 'all'
                      ? colors.accent
                      : colors.surface,
                },
                templateCategory !== 'all' && getCardElevation(isDark),
              ]}
            >
              <Text
                style={[
                  styles.tplCatText,
                  {
                    color:
                      templateCategory === 'all'
                        ? colors.onAccent
                        : colors.text,
                  },
                ]}
              >
                All ({SERVICE_TEMPLATES.length})
              </Text>
            </Pressable>
            {CATEGORY_LIST.map((cat) => {
              const active = templateCategory === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setTemplateCategory(cat.id)}
                  hitSlop={{ top: 5, bottom: 5 }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.tplCatChip,
                    {
                      backgroundColor: active
                        ? colors.accent
                        : colors.surface,
                    },
                    !active && getCardElevation(isDark),
                  ]}
                >
                  <Text
                    style={[
                      styles.tplCatText,
                      { color: active ? colors.onAccent : colors.text },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View
            style={[
              styles.groupedListCard,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <Pressable
              onPress={() => {
                setTemplateId(undefined);
                setName('');
                setAmountStr('');
                setCurrency(homeCurrency);
                setCycleUnit('month');
                setCycleCountStr('1');
                setNextBillingDate(addCycle(today, 'month', 1));
                setCategoryId('other');
                setPaymentMethod(paymentMethods[0] ?? 'Visa');
                setReminderDaysBefore(3);
                setIsTrial(false);
                setTrialEndsAt(addDaysToDateString(today, 7));
                setColor(COLOR_SWATCHES[0]);
                setIconText('');
                setCancelUrl(undefined);
                setCancelSteps(undefined);
                setNotes('');
                setShowMoreDetails(false);
                setFieldErrors({});
                setStep('form');
              }}
              onHoverIn={() => setHoveredId('custom')}
              onHoverOut={() =>
                setHoveredId((curr) => (curr === 'custom' ? null : curr))
              }
              style={({ pressed }) => [
                styles.templateRow,
                {
                  backgroundColor:
                    pressed || hoveredId === 'custom'
                      ? colors.surfaceSubtle
                      : 'transparent',
                },
              ]}
              accessibilityRole="button"
            >
              <View
                style={[
                  styles.customIconBox,
                  {
                    backgroundColor: colors.accentSoft,
                    borderColor: colors.accentBorder,
                  },
                ]}
              >
                <AppIcon name="add" size={17} color={colors.accent} />
              </View>
              <View style={styles.customCopy}>
                <Text style={[styles.tplName, { color: colors.text }]}>
                  Create custom subscription
                </Text>
                <Text style={[styles.tplSub, { color: colors.textSecondary }]}>
                  Any gym, utility, SaaS, or local membership
                </Text>
              </View>
              <AppIcon
                name="chevron-forward"
                size={15}
                color={colors.textMuted}
              />
            </Pressable>

            {filteredTemplates.map((tpl) => {
              const hovered = hoveredId === tpl.id;
              return (
                <React.Fragment key={tpl.id}>
                  <HairlineDivider insetLeft={62} />
                  <Pressable
                    onPress={() => applyTemplate(tpl)}
                    onHoverIn={() => setHoveredId(tpl.id)}
                    onHoverOut={() =>
                      setHoveredId((curr) => (curr === tpl.id ? null : curr))
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${tpl.name}, ${formatCurrency(
                      tpl.defaultAmount,
                      tpl.defaultCurrency
                    )} per ${tpl.defaultCycleUnit}`}
                    style={({ pressed }) => [
                      styles.templateRow,
                      {
                        backgroundColor:
                          pressed || hovered
                            ? colors.surfaceSubtle
                            : 'transparent',
                      },
                    ]}
                  >
                    <ServiceBadge
                      templateId={tpl.id}
                      name={tpl.name}
                      iconText={tpl.monogram}
                      color={tpl.color}
                      size={36}
                    />
                    <View style={styles.tplInfo}>
                      <Text style={[styles.tplName, { color: colors.text }]}>
                        {tpl.name}
                      </Text>
                      <Text
                        style={[
                          styles.tplSub,
                          TABULAR_NUMS,
                          { color: colors.textMuted, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        {formatCurrency(tpl.defaultAmount, tpl.defaultCurrency)}
                        /{tpl.defaultCycleUnit}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.addBox,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <AppIcon name="add" size={14} color={colors.text} />
                    </View>
                  </Pressable>
                </React.Fragment>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={styles.formContent}
          showsVerticalScrollIndicator={false}
        >
          {!existing ? (
            <View style={styles.stepIndicatorRow}>
              <Text
                style={[
                  styles.stepIndicatorText,
                  { color: colors.textMuted, fontFamily: FONT_NUMERIC },
                ]}
              >
                Confirm details
              </Text>
            </View>
          ) : null}

          {/* Live Cost Preview Bar (shows exact annual impact before committing) */}
          <View
            style={[
              styles.costSummaryBar,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accentBorder,
              },
            ]}
          >
            <View style={styles.costSummaryLeft}>
              <Text style={[styles.costEyebrow, { color: colors.accentDark }]}>
                Yearly commitment
              </Text>
              <RollingNumber
                value={liveCostPreview.yearly}
                formatted={formatCurrency(liveCostPreview.yearly, homeCurrency)}
                suffix="/yr"
                style={[
                  styles.costYearlyVal,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              />
            </View>
            <RollingNumber
              value={liveCostPreview.monthly}
              formatted={formatCurrency(liveCostPreview.monthly, homeCurrency)}
              suffix="/mo"
              style={[
                styles.costMonthlyVal,
                { color: colors.accentDark, fontFamily: FONT_NUMERIC },
              ]}
            />
          </View>

          {/* Group 1: Essentials (Name, Price, Cycle, Next Bill) */}
          <View style={styles.sectionBlock}>
            <Text
              style={[styles.outsideHeading, { color: colors.textSecondary }]}
            >
              Service & cost
            </Text>
            <View
              style={[
                styles.formCard,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <View style={styles.previewHeader}>
                <View style={styles.previewBadgeWrap}>
                  <ServiceBadge
                    templateId={templateId}
                    name={name}
                    iconText={iconText || name.slice(0, 2) || 'SB'}
                    color={color}
                    size={40}
                  />
                </View>
                <View style={styles.flexOne}>
                  <FormField
                    label="Service name"
                    error={fieldErrors.name}
                    shakeKey={shakeSeq}
                  >
                    <TextInput
                      ref={nameInputRef}
                      value={name}
                      onChangeText={(val) => {
                        setName(val);
                        if (fieldErrors.name && val.trim()) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            name: undefined,
                          }));
                        }
                      }}
                      placeholder="e.g. Netflix, Gym, iCloud+"
                      placeholderTextColor={colors.textMuted}
                      accessibilityLabel="Service name"
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: fieldErrors.name
                            ? colors.danger
                            : colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </FormField>
                </View>
              </View>

              <FormField
                label="Amount"
                error={fieldErrors.amount}
                shakeKey={shakeSeq}
              >
                <TextInput
                  ref={amountInputRef}
                  value={amountStr}
                  onChangeText={(val) => {
                    setAmountStr(val);
                    const parsed = parseAmountInput(val);
                    if (
                      fieldErrors.amount &&
                      Number.isFinite(parsed) &&
                      parsed >= 0
                    ) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        amount: undefined,
                      }));
                    }
                  }}
                  placeholder="15.49"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Subscription amount"
                  style={[
                    styles.input,
                    styles.amountInput,
                    TABULAR_NUMS,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: fieldErrors.amount
                        ? colors.danger
                        : colors.border,
                      color: colors.text,
                      fontFamily: FONT_SANS,
                    },
                  ]}
                />
              </FormField>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.text }]}>
                  Currency
                </Text>
                <View style={styles.chipWrap}>
                  {QUICK_CURRENCIES.map((code) => {
                    const active = currency === code;
                    return (
                      <Pressable
                        key={code}
                        onPress={() => setCurrency(code)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.accent
                              : colors.surfaceSubtle,
                            borderColor: active
                              ? colors.accent
                              : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              fontFamily: FONT_NUMERIC,
                              color: active ? colors.onAccent : colors.text,
                            },
                          ]}
                        >
                          {code}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>

          {/* Group 2: Billing Schedule */}
          <View style={styles.sectionBlock}>
            <Text
              style={[styles.outsideHeading, { color: colors.textSecondary }]}
            >
              Billing schedule
            </Text>
            <View
              style={[
                styles.formCard,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.text }]}>
                  Billing cycle
                </Text>
                <View style={styles.chipWrap}>
                  {(
                    [
                      { unit: 'week', label: 'Weekly' },
                      { unit: 'month', label: 'Monthly' },
                      { unit: 'quarter', label: 'Quarterly' },
                      { unit: 'year', label: 'Yearly' },
                      { unit: 'day', label: 'Daily' },
                    ] as const
                  ).map((c) => {
                    const active = cycleUnit === c.unit;
                    return (
                      <Pressable
                        key={c.unit}
                        onPress={() => setCycleUnit(c.unit)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.accent
                              : colors.surfaceSubtle,
                            borderColor: active
                              ? colors.accent
                              : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: active ? colors.onAccent : colors.text,
                            },
                          ]}
                        >
                          {c.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <FormField
                label="Next billing date"
                error={fieldErrors.nextBillingDate}
                shakeKey={shakeSeq}
              >
                <DateField
                  value={nextBillingDate}
                  onChange={(val) => {
                    setNextBillingDate(val);
                    if (fieldErrors.nextBillingDate && isValidDateString(val)) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        nextBillingDate: undefined,
                      }));
                    }
                  }}
                  accessibilityLabel="Next billing date"
                  invalid={Boolean(fieldErrors.nextBillingDate)}
                />
              </FormField>

              <View style={styles.chipWrap}>
                {[
                  { label: 'Today', date: today },
                  { label: '+7 days', date: addDaysToDateString(today, 7) },
                  { label: '+1 month', date: addCycle(today, 'month', 1) },
                  { label: '+1 year', date: addCycle(today, 'year', 1) },
                ].map((quick) => (
                  <Pressable
                    key={quick.label}
                    accessibilityRole="button"
                    accessibilityLabel={`Set next billing date to ${quick.label.toLowerCase()}`}
                    hitSlop={6}
                    onPress={() => {
                      setNextBillingDate(quick.date);
                      if (fieldErrors.nextBillingDate) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          nextBillingDate: undefined,
                        }));
                      }
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.chipText, { color: colors.textSecondary }]}
                    >
                      {quick.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          {/* Group 3: Trial Guardian (Smooth CollapsibleSection) */}
          <View style={styles.sectionBlock}>
            <Text
              style={[styles.outsideHeading, { color: colors.textSecondary }]}
            >
              Free trial
            </Text>
            <View
              style={[
                styles.formCard,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <View style={styles.switchRow}>
                <View style={styles.flexOne}>
                  <Text style={[styles.label, { color: colors.text }]}>
                    This is a free trial
                  </Text>
                  <Text
                    style={[styles.switchSub, { color: colors.textSecondary }]}
                  >
                    Subtrak shows when it ends and what it will charge
                  </Text>
                </View>
                <Switch
                  value={isTrial}
                  onValueChange={setIsTrial}
                  trackColor={{
                    false: colors.borderStrong,
                    true: colors.accent,
                  }}
                  thumbColor={SWITCH_THUMB}
                  ios_backgroundColor={colors.borderStrong}
                  // react-native-web draws the "on" thumb teal unless told otherwise.
                  {...({ activeThumbColor: SWITCH_THUMB } as object)}
                  accessibilityLabel="This is a free trial"
                />
              </View>

              <CollapsibleSection expanded={isTrial}>
                <View style={styles.trialFields}>
                  <FormField
                    label="Trial ends on"
                    error={fieldErrors.trialEndsAt}
                    shakeKey={shakeSeq}
                  >
                    <DateField
                      value={trialEndsAt}
                      onChange={(val) => {
                        setTrialEndsAt(val);
                        if (fieldErrors.trialEndsAt && isValidDateString(val)) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            trialEndsAt: undefined,
                          }));
                        }
                      }}
                      accessibilityLabel="Trial end date"
                      invalid={Boolean(fieldErrors.trialEndsAt)}
                    />
                  </FormField>
                  <View style={styles.chipWrap}>
                    {[2, 3, 7, 14].map((d) => (
                      <Pressable
                        key={d}
                        accessibilityRole="button"
                        accessibilityLabel={`Trial ends in ${d} days`}
                        hitSlop={6}
                        onPress={() => {
                          setTrialEndsAt(addDaysToDateString(today, d));
                          if (fieldErrors.trialEndsAt) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              trialEndsAt: undefined,
                            }));
                          }
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: colors.surfaceSubtle,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: colors.textSecondary },
                          ]}
                        >
                          +{d} days
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </CollapsibleSection>
            </View>
          </View>

          {/* Group 4: Progressive Disclosure — Optional Organization & Notes */}
          <View style={styles.sectionBlock}>
            <View
              style={[
                styles.groupedListCard,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <Pressable
                onPress={() => setShowMoreDetails((prev) => !prev)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showMoreDetails }}
                accessibilityLabel="Toggle optional details"
                style={({ pressed }) => [
                  styles.disclosureHeader,
                  pressed && { backgroundColor: colors.surfaceSubtle },
                ]}
              >
                <View style={styles.disclosureCopy}>
                  <Text style={[styles.label, { color: colors.text }]}>
                    More details
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.disclosureSub,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {moreSummary}
                  </Text>
                </View>
                <AppIcon
                  name={showMoreDetails ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textMuted}
                />
              </Pressable>

              <CollapsibleSection expanded={showMoreDetails}>
                <View
                  style={[
                    styles.disclosureBody,
                    { borderTopColor: colors.divider },
                  ]}
                >
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Category
                    </Text>
                    <View style={styles.chipWrap}>
                      {CATEGORY_LIST.map((cat) => {
                        const active = categoryId === cat.id;
                        return (
                          <Pressable
                            key={cat.id}
                            onPress={() => setCategoryId(cat.id)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active
                                  ? colors.accent
                                  : colors.surfaceSubtle,
                                borderColor: active
                                  ? colors.accent
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                {
                                  color: active
                                    ? colors.onAccent
                                    : colors.text,
                                },
                              ]}
                            >
                              {cat.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Payment method
                    </Text>
                    <View style={styles.chipWrap}>
                      {paymentMethods.map((pm) => {
                        const active = paymentMethod === pm;
                        return (
                          <Pressable
                            key={pm}
                            onPress={() => setPaymentMethod(pm)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active
                                  ? colors.accent
                                  : colors.surfaceSubtle,
                                borderColor: active
                                  ? colors.accent
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                {
                                  color: active
                                    ? colors.onAccent
                                    : colors.text,
                                },
                              ]}
                            >
                              {pm}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Remind me before charge
                    </Text>
                    <View style={styles.chipWrap}>
                      {[1, 3, 7].map((days) => {
                        const active = reminderDaysBefore === days;
                        return (
                          <Pressable
                            key={days}
                            onPress={() => setReminderDaysBefore(days)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active
                                  ? colors.accent
                                  : colors.surfaceSubtle,
                                borderColor: active
                                  ? colors.accent
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                {
                                  color: active
                                    ? colors.onAccent
                                    : colors.text,
                                },
                              ]}
                            >
                              {days} {days === 1 ? 'day' : 'days'} before
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.countRow}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Repeat every N {cycleUnit}(s)
                    </Text>
                    <TextInput
                      value={cycleCountStr}
                      onChangeText={setCycleCountStr}
                      keyboardType="number-pad"
                      accessibilityLabel="Repeat count"
                      style={[
                        styles.smallInput,
                        TABULAR_NUMS,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                          color: colors.text,
                          fontFamily: FONT_NUMERIC,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Badge dot accent
                    </Text>
                    <View style={styles.swatchRow}>
                      {COLOR_SWATCHES.map((swatch) => {
                        const active = color === swatch;
                        return (
                          <Pressable
                            key={swatch}
                            onPress={() => setColor(swatch)}
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel={`Select dot color ${swatch}`}
                            accessibilityState={{ selected: active }}
                            style={[
                              styles.swatchOuter,
                              active && {
                                borderColor: colors.text,
                                borderWidth: 1.5,
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.swatchDot,
                                { backgroundColor: swatch },
                              ]}
                            />
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <FormField
                    label="Billing or cancel page link"
                    hint="Opened directly from renewal alerts"
                  >
                    <TextInput
                      value={cancelUrl ?? ''}
                      onChangeText={(val) => setCancelUrl(val)}
                      placeholder="https://…"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="url"
                      autoCapitalize="none"
                      autoCorrect={false}
                      accessibilityLabel="Billing or cancel page link"
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                          color: colors.text,
                          fontFamily: FONT_SANS,
                        },
                      ]}
                    />
                  </FormField>

                  <FormField label="Notes" hint="Optional">
                    <TextInput
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="Account email, shared with roommate, etc."
                      placeholderTextColor={colors.textMuted}
                      multiline
                      accessibilityLabel="Notes"
                      style={[
                        styles.input,
                        styles.notesInput,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </FormField>
                </View>
              </CollapsibleSection>
            </View>
          </View>

          <Button
            label={existing ? 'Save changes' : 'Save subscription'}
            onPress={handleSave}
            variant="accent"
            size="lg"
            fullWidth
          />
        </ScrollView>
      )}

      <PlansSheet
        visible={proModalVisible}
        reason={LIMIT_REACHED_MESSAGE}
        onClose={() => setProModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  headerBar: {
    height: 52,
  },
  headerInner: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerBackBtn: {
    minHeight: 44,
    minWidth: 76,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerActionText: {
    fontSize: 17,
    fontWeight: '400',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
    flex: 1,
  },
  headerSpacer: {
    width: 76,
  },
  pickContent: {
    width: '100%',
    maxWidth: 660,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 48,
    gap: 14,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.control,
    paddingLeft: 12,
    paddingRight: 8,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    height: '100%',
  },
  clearBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tplCatScroll: {
    maxHeight: 42,
    flexGrow: 0,
  },
  tplCatContent: {
    gap: 8,
    alignItems: 'center',
    paddingVertical: 2,
    paddingRight: 16,
  },
  tplCatChip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    justifyContent: 'center',
  },
  tplCatText: {
    fontSize: 14,
    fontWeight: '500',
  },
  groupedListCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  templateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  customIconBox: {
    width: 36,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customCopy: {
    flex: 1,
    gap: 2,
  },
  tplInfo: {
    flex: 1,
    gap: 2,
  },
  tplName: {
    fontSize: 14,
    fontWeight: '600',
  },
  tplSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  formContent: {
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 56,
    gap: 18,
  },
  sectionBlock: {
    gap: 8,
  },
  outsideHeading: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  formCard: {
    borderRadius: RADIUS.outer,
    padding: 18,
    gap: 14,
  },
  flexOne: {
    flex: 1,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  previewBadgeWrap: {
    paddingTop: 22,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: 12,
    height: 44,
    // 16px keeps iOS Safari from zooming the page when the field is focused.
    fontSize: 16,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  swatchOuter: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  amountInput: {
    fontSize: 18,
    fontWeight: '700',
    height: 44,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 0,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  smallInput: {
    width: 72,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: 10,
    height: 44,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchSub: {
    fontSize: 12,
    marginTop: 2,
  },
  trialFields: {
    gap: 10,
  },
  stepIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepIndicatorText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  costSummaryBar: {
    borderRadius: RADIUS.outer,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  costSummaryLeft: {
    gap: 2,
    minWidth: 0,
    flexShrink: 1,
  },
  costEyebrow: {
    fontSize: 11,
    fontWeight: '600',
  },
  costYearlyVal: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  costMonthlyVal: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 0,
  },
  disclosureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  disclosureCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  disclosureSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  disclosureBody: {
    borderTopWidth: 1,
    padding: 16,
    gap: 14,
  },
  notesInput: {
    height: 78,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
});
