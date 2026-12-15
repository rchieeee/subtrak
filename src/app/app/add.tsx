import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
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
import { ProPreviewModal } from '../../components/ProPreviewModal';
import { ServiceBadge } from '../../components/ServiceBadge';
import { AppIcon } from '../../components/ui/AppIcon';
import { Button } from '../../components/ui/Button';
import { CollapsibleSection } from '../../components/ui/CollapsibleSection';
import { FormField } from '../../components/ui/FormField';
import { FrostedSurface } from '../../components/ui/FrostedSurface';
import { RollingNumber } from '../../components/ui/RollingNumber';
import { HairlineDivider } from '../../components/ui/Surface';
import { useToast } from '../../context/ToastContext';
import { CATEGORIES, CATEGORY_LIST } from '../../data/categories';
import { QUICK_CURRENCIES } from '../../data/currencies';
import { SERVICE_TEMPLATES } from '../../data/templates';
import { canAddActiveSubscription } from '../../lib/entitlements';
import {
  addCycle,
  addDaysToDateString,
  convertCurrency,
  formatCurrency,
  getTodayLocalDateString,
  isValidDateString,
  normalizeToMonthly,
  normalizeToYearly,
} from '../../lib/money';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import { useReducedMotion } from '../../theme/motion';
import {
  FONT_MONO,
  FONT_SANS,
  getCardElevation,
  RADIUS,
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
  const reducedMotion = useReducedMotion();
  const { showToast } = useToast();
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
  const dateInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const trialDateInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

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
    const parsedAmount = Number.parseFloat(amountStr);
    const parsedCount = Math.max(1, Number.parseInt(cycleCountStr, 10) || 1);

    const nextErrors: FieldErrors = {};
    if (!cleanName) {
      nextErrors.name = 'Enter a service name.';
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      nextErrors.amount = 'Enter a valid price amount.';
    }
    if (!isValidDateString(nextBillingDate)) {
      nextErrors.nextBillingDate =
        'Use YYYY-MM-DD format (for example, 2026-12-25).';
    }
    if (isTrial && !isValidDateString(trialEndsAt)) {
      nextErrors.trialEndsAt =
        'Use YYYY-MM-DD format (for example, 2026-12-20).';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setShakeSeq((prev) => prev + 1);
      if (nextErrors.name) {
        nameInputRef.current?.focus();
      } else if (nextErrors.amount) {
        amountInputRef.current?.focus();
      } else if (nextErrors.nextBillingDate) {
        dateInputRef.current?.focus();
      } else if (nextErrors.trialEndsAt) {
        trialDateInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});

    if (existing) {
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
        cancelUrl,
        cancelSteps,
        notes,
      });
      router.back();
      showToast({
        message: `Updated ${cleanName}`,
        detail: `${formatCurrency(parsedAmount, currency)}/${cycleUnit}`,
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
      cancelUrl,
      cancelSteps,
      notes,
    });
    router.back();
    showToast({
      message: `Added ${cleanName}`,
      detail: `${formatCurrency(parsedAmount, currency)}/${cycleUnit}`,
      tone: 'success',
    });
  };

  const liveCostPreview = useMemo(() => {
    const raw = Number.parseFloat(amountStr);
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
                router.back();
              }
            }}
            hitSlop={6}
            style={({ pressed }) => [
              styles.headerBackBtn,
              getCardElevation(isDark),
              {
                backgroundColor: colors.surface,
                transform:
                  pressed && !reducedMotion ? [{ scale: 0.96 }] : undefined,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              !existing && effectiveStep === 'form'
                ? 'Back to templates'
                : 'Cancel'
            }
          >
            <AppIcon name="arrow-back" size={15} color={colors.text} />
            <Text style={[styles.headerActionText, { color: colors.text }]}>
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
                { color: colors.textMuted, fontFamily: FONT_MONO },
              ]}
            >
              STEP 1 OF 2 · PICK A SERVICE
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
              placeholder="Search 60+ services (Netflix, ChatGPT, iCloud...)"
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
              accessibilityRole="button"
              accessibilityState={{ selected: templateCategory === 'all' }}
              style={[
                styles.tplCatChip,
                {
                  backgroundColor:
                    templateCategory === 'all'
                      ? colors.inverseBg
                      : colors.surface,
                  borderColor:
                    templateCategory === 'all'
                      ? colors.inverseBg
                      : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.tplCatText,
                  {
                    color:
                      templateCategory === 'all'
                        ? colors.inverseText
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
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.tplCatChip,
                    {
                      backgroundColor: active
                        ? colors.inverseBg
                        : colors.surface,
                      borderColor: active ? colors.inverseBg : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tplCatText,
                      { color: active ? colors.inverseText : colors.text },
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
                setCancelUrl(undefined);
                setCancelSteps(undefined);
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
                          { color: colors.textMuted, fontFamily: FONT_MONO },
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
                  { color: colors.textMuted, fontFamily: FONT_MONO },
                ]}
              >
                STEP 2 OF 2 · CONFIRM DETAILS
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
                { color: colors.accentDark, fontFamily: FONT_MONO },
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
                    const parsed = Number.parseFloat(val);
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
                              ? colors.inverseBg
                              : colors.surfaceSubtle,
                            borderColor: active
                              ? colors.inverseBg
                              : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              fontFamily: FONT_MONO,
                              color: active ? colors.inverseText : colors.text,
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
                              ? colors.inverseBg
                              : colors.surfaceSubtle,
                            borderColor: active
                              ? colors.inverseBg
                              : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: active ? colors.inverseText : colors.text,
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
                hint="YYYY-MM-DD"
                error={fieldErrors.nextBillingDate}
                shakeKey={shakeSeq}
              >
                <TextInput
                  ref={dateInputRef}
                  value={nextBillingDate}
                  onChangeText={(val) => {
                    setNextBillingDate(val);
                    if (
                      fieldErrors.nextBillingDate &&
                      isValidDateString(val)
                    ) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        nextBillingDate: undefined,
                      }));
                    }
                  }}
                  placeholder="2026-12-25"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Next billing date"
                  style={[
                    styles.input,
                    TABULAR_NUMS,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: fieldErrors.nextBillingDate
                        ? colors.danger
                        : colors.border,
                      color: colors.text,
                      fontFamily: FONT_MONO,
                    },
                  ]}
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
              Trial guardian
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
                    Free trial tracking
                  </Text>
                  <Text
                    style={[styles.switchSub, { color: colors.textSecondary }]}
                  >
                    Flag prominently before it converts to paid
                  </Text>
                </View>
                <Switch
                  value={isTrial}
                  onValueChange={setIsTrial}
                  trackColor={{
                    false: colors.borderStrong,
                    true: colors.warning,
                  }}
                  accessibilityLabel="Toggle free trial tracking"
                />
              </View>

              <CollapsibleSection expanded={isTrial}>
                <View style={styles.trialFields}>
                  <FormField
                    label="Trial ends on"
                    hint="YYYY-MM-DD"
                    error={fieldErrors.trialEndsAt}
                    shakeKey={shakeSeq}
                  >
                    <TextInput
                      ref={trialDateInputRef}
                      value={trialEndsAt}
                      onChangeText={(val) => {
                        setTrialEndsAt(val);
                        if (fieldErrors.trialEndsAt && isValidDateString(val)) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            trialEndsAt: undefined,
                          }));
                        }
                      }}
                      placeholder="2026-12-20"
                      placeholderTextColor={colors.textMuted}
                      accessibilityLabel="Trial end date"
                      style={[
                        styles.input,
                        TABULAR_NUMS,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: fieldErrors.trialEndsAt
                            ? colors.danger
                            : colors.border,
                          color: colors.text,
                          fontFamily: FONT_MONO,
                        },
                      ]}
                    />
                  </FormField>
                  <View style={styles.chipWrap}>
                    {[2, 3, 7, 14].map((d) => (
                      <Pressable
                        key={d}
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
                                  ? colors.inverseBg
                                  : colors.surfaceSubtle,
                                borderColor: active
                                  ? colors.inverseBg
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                {
                                  color: active
                                    ? colors.inverseText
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
                                  ? colors.inverseBg
                                  : colors.surfaceSubtle,
                                borderColor: active
                                  ? colors.inverseBg
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                {
                                  color: active
                                    ? colors.inverseText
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
                                  ? colors.inverseBg
                                  : colors.surfaceSubtle,
                                borderColor: active
                                  ? colors.inverseBg
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                {
                                  color: active
                                    ? colors.inverseText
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
                          fontFamily: FONT_MONO,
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

      <ProPreviewModal
        visible={proModalVisible}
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
    height: 58,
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
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    flex: 1,
  },
  headerSpacer: {
    width: 72,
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
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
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
    maxHeight: 38,
    flexGrow: 0,
  },
  tplCatContent: {
    gap: 6,
    alignItems: 'center',
    paddingRight: 16,
  },
  tplCatChip: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    justifyContent: 'center',
  },
  tplCatText: {
    fontSize: 12,
    fontWeight: '600',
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
    height: 38,
    fontSize: 14,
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
    height: 30,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  smallInput: {
    width: 68,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: 10,
    height: 36,
    textAlign: 'center',
    fontSize: 14,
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
