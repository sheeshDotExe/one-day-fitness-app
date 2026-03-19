"use client";

import { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flame,
  Plus,
  Save,
  Search,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { addDays, todayLocalDate } from '@/lib/date';

type NutritionApiItem = {
  code?: string | null;
  display_name?: string | null;
  amount?: number | null;
  unit?: string | null;
};

type ProductResult = {
  id: number;
  name: string;
  brand?: string | null;
  vendor?: string | null;
  ean?: string | null;
  image?: string | null;
  current_price?: number | null;
  current_unit_price?: number | null;
  weight?: number | null;
  weight_unit?: string | null;
  nutrition?: NutritionApiItem[] | null;
};

type MealItemRow = {
  id: string;
  meal_id: string;
  product_id?: number | null;
  product_name: string;
  product_brand: string | null;
  grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  line_price: number;
  ean: string | null;
  created_at?: string;
};

type MealRow = {
  id: string;
  meal_name: string;
  meal_time: string | null;
  meal_key: string | null;
  meal_order: number;
  is_default: boolean | null;
};

type MealWithItems = MealRow & {
  items: MealItemRow[];
};

type ManualNutritionTotals = {
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
};

type RecentItem = {
  key: string;
  product_id?: number | null;
  product_name: string;
  product_brand: string | null;
  ean: string | null;
  perGramCalories: number;
  perGramProtein: number;
  perGramCarbs: number;
  perGramFat: number;
  perGramPrice: number;
  last_added_at: string;
};

const defaultMeals = [
  { meal_key: 'breakfast', meal_name: 'Breakfast', meal_order: 1, meal_time: '08:00', is_default: true },
  { meal_key: 'lunch', meal_name: 'Lunch', meal_order: 2, meal_time: '12:00', is_default: true },
  { meal_key: 'dinner', meal_name: 'Dinner', meal_order: 3, meal_time: '18:00', is_default: true },
  { meal_key: 'snacks', meal_name: 'Snacks', meal_order: 4, meal_time: '20:00', is_default: true },
] as const;

function formatCurrency(value: number) {
  return new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK' }).format(value || 0);
}

function round(value: number, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function extractNutritionPer100(nutrition?: NutritionApiItem[] | null) {
  const normalized = nutrition ?? [];
  const findAmount = (matches: string[]) => {
    const row = normalized.find((item) => {
      const hay = `${item.code ?? ''} ${item.display_name ?? ''}`.toLowerCase();
      return matches.some((needle) => hay.includes(needle));
    });
    return Number(row?.amount ?? 0);
  };

  return {
    calories: findAmount(['kcal', 'energi kcal', 'energy kcal']),
    protein: findAmount(['protein']),
    carbs: findAmount(['karbo', 'carbo']),
    fat: findAmount(['fett', 'fat']),
  };
}

function normalizeWeightToGrams(weight?: number | null, unit?: string | null) {
  if (!weight || !unit) return null;
  const lower = unit.toLowerCase();
  if (lower === 'g') return weight;
  if (lower === 'kg') return weight * 1000;
  if (lower === 'hg') return weight * 100;
  if (lower === 'ml') return weight;
  if (lower === 'cl') return weight * 10;
  if (lower === 'dl') return weight * 100;
  if (lower === 'l') return weight * 1000;
  return null;
}

function estimateLinePrice(product: ProductResult, grams: number) {
  const packageGrams = normalizeWeightToGrams(product.weight, product.weight_unit);

  if (packageGrams && product.current_price) {
    return round((product.current_price * grams) / packageGrams, 2);
  }

  const unit = product.weight_unit?.toLowerCase() ?? '';
  if (product.current_unit_price) {
    if (['g', 'kg', 'hg'].includes(unit)) {
      return round(product.current_unit_price * (grams / 1000), 2);
    }
    if (['ml', 'cl', 'dl', 'l'].includes(unit)) {
      return round(product.current_unit_price * (grams / 1000), 2);
    }
  }

  return 0;
}

function computeItemFromProduct(product: ProductResult, grams: number) {
  const per100 = extractNutritionPer100(product.nutrition);
  const multiplier = grams / 100;

  return {
    product_name: product.name,
    product_brand: product.brand ?? product.vendor ?? null,
    ean: product.ean ?? null,
    grams,
    calories: round(per100.calories * multiplier),
    protein_g: round(per100.protein * multiplier),
    carbs_g: round(per100.carbs * multiplier),
    fat_g: round(per100.fat * multiplier),
    line_price: estimateLinePrice(product, grams),
  };
}

function computeItemFromRecent(recent: RecentItem, grams: number) {
  return {
    product_name: recent.product_name,
    product_brand: recent.product_brand,
    ean: recent.ean,
    grams,
    calories: round(recent.perGramCalories * grams),
    protein_g: round(recent.perGramProtein * grams),
    carbs_g: round(recent.perGramCarbs * grams),
    fat_g: round(recent.perGramFat * grams),
    line_price: round(recent.perGramPrice * grams, 2),
  };
}

function mealTotals(meal: MealWithItems) {
  return meal.items.reduce(
    (acc, item) => {
      acc.calories += Number(item.calories ?? 0);
      acc.protein += Number(item.protein_g ?? 0);
      acc.carbs += Number(item.carbs_g ?? 0);
      acc.fat += Number(item.fat_g ?? 0);
      acc.price += Number(item.line_price ?? 0);
      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, price: 0 },
  );
}

function buildRecentItems(rows: MealItemRow[]) {
  const grouped = new Map<string, RecentItem>();

  rows.forEach((row) => {
    const grams = Number(row.grams || 0);
    if (!grams) return;
    const key = row.ean || `${row.product_id ?? 'na'}:${row.product_name}:${row.product_brand ?? ''}`;
    if (grouped.has(key)) return;

    grouped.set(key, {
      key,
      product_id: row.product_id ?? null,
      product_name: row.product_name,
      product_brand: row.product_brand,
      ean: row.ean,
      perGramCalories: Number(row.calories || 0) / grams,
      perGramProtein: Number(row.protein_g || 0) / grams,
      perGramCarbs: Number(row.carbs_g || 0) / grams,
      perGramFat: Number(row.fat_g || 0) / grams,
      perGramPrice: Number(row.line_price || 0) / grams,
      last_added_at: row.created_at || new Date().toISOString(),
    });
  });

  return [...grouped.values()].sort(
    (a, b) => new Date(b.last_added_at).getTime() - new Date(a.last_added_at).getTime(),
  );
}

export function NutritionDashboard() {
  const [selectedDate, setSelectedDate] = useState(todayLocalDate());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meals, setMeals] = useState<MealWithItems[]>([]);
  const [newMealName, setNewMealName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeQuery, setBarcodeQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ProductResult[]>([]);
  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);
  const [isAddFoodOpen, setIsAddFoodOpen] = useState(false);
  const [activeMealId, setActiveMealId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<ProductResult | null>(null);
  const [selectedRecentItem, setSelectedRecentItem] = useState<RecentItem | null>(null);
  const [selectedAmount, setSelectedAmount] = useState('100');
  const [manualEntryOpen, setManualEntryOpen] = useState(false);
  const [manualTotals, setManualTotals] = useState<ManualNutritionTotals>({ calories: '', protein: '', carbs: '', fat: '' });

  useEffect(() => {
    void loadDay(selectedDate);
  }, [selectedDate]);

  const subtitle = useMemo(() => {
    return new Intl.DateTimeFormat('en', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(`${selectedDate}T12:00:00`));
  }, [selectedDate]);

  const activeMeal = useMemo(
    () => meals.find((meal) => meal.id === activeMealId) ?? null,
    [meals, activeMealId],
  );

  const dayTotals = useMemo(
    () =>
      meals.reduce(
        (acc, meal) => {
          const totals = mealTotals(meal);
          acc.calories += totals.calories;
          acc.protein += totals.protein;
          acc.carbs += totals.carbs;
          acc.fat += totals.fat;
          acc.price += totals.price;
          return acc;
        },
        { calories: 0, protein: 0, carbs: 0, fat: 0, price: 0 },
      ),
    [meals],
  );

  const hasMealItems = useMemo(() => meals.some((meal) => meal.items.length > 0), [meals]);

  const displayTotals = useMemo(() => {
    if (hasMealItems) return dayTotals;
    return {
      calories: Number(manualTotals.calories || 0),
      protein: Number(manualTotals.protein || 0),
      carbs: Number(manualTotals.carbs || 0),
      fat: Number(manualTotals.fat || 0),
      price: 0,
    };
  }, [dayTotals, hasMealItems, manualTotals]);

  const filteredRecentItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recentItems;
    return recentItems.filter((item) => {
      const hay = `${item.product_name} ${item.product_brand ?? ''} ${item.ean ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [recentItems, searchQuery]);

  const displayResults = searchResults.length > 0 ? 'search' : 'recent';

  async function getUserId() {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error('You need to be signed in before nutrition can load.');
    return user.id;
  }

  async function ensureDefaultMeals(userId: string, date: string) {
    const { data: existing, error } = await supabase
      .from('nutrition_meals')
      .select('id, meal_key, created_at')
      .eq('user_id', userId)
      .eq('log_date', date)
      .order('created_at', { ascending: true });

    if (error) throw error;

    const existingKeys = new Set((existing ?? []).map((meal) => meal.meal_key).filter(Boolean));
    const missingMeals = defaultMeals.filter((meal) => !existingKeys.has(meal.meal_key));

    if (missingMeals.length > 0) {
      const { error: insertError } = await supabase.from('nutrition_meals').insert(
        missingMeals.map((meal) => ({ ...meal, user_id: userId, log_date: date })),
      );

      if (insertError) throw insertError;
    }
  }

  async function loadRecentItems(userId: string) {
    const { data, error: recentError } = await supabase
      .from('nutrition_meal_items')
      .select('id, product_id, product_name, product_brand, grams, calories, protein_g, carbs_g, fat_g, line_price, ean, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(60);

    if (recentError) throw recentError;
    setRecentItems(buildRecentItems((data ?? []) as MealItemRow[]));
  }

  async function loadDay(date: string) {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const userId = await getUserId();
      await ensureDefaultMeals(userId, date);
      await loadRecentItems(userId);

      const { data: mealRows, error: mealError } = await supabase
        .from('nutrition_meals')
        .select('id, meal_name, meal_time, meal_key, meal_order, is_default')
        .eq('user_id', userId)
        .eq('log_date', date)
        .order('meal_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (mealError) throw mealError;

      const mealIds = (mealRows ?? []).map((meal) => meal.id);
      let itemRows: MealItemRow[] = [];

      if (mealIds.length > 0) {
        const { data, error: itemError } = await supabase
          .from('nutrition_meal_items')
          .select('id, meal_id, product_id, product_name, product_brand, grams, calories, protein_g, carbs_g, fat_g, line_price, ean, created_at')
          .in('meal_id', mealIds)
          .order('created_at', { ascending: true });

        if (itemError) throw itemError;
        itemRows = (data ?? []) as MealItemRow[];
      }

      const uniqueMeals = Array.from(
        new Map(
          (mealRows ?? []).map((meal) => {
            const typedMeal = meal as MealRow;
            const dedupeKey = typedMeal.meal_key || `${typedMeal.meal_name}-${typedMeal.meal_time}`;
            return [dedupeKey, typedMeal];
          }),
        ).values(),
      );

      const mealsWithItems: MealWithItems[] = uniqueMeals.map((meal) => ({
        ...(meal as MealRow),
        items: itemRows.filter((item) => item.meal_id === meal.id),
      }));

      const { data: nutritionLog } = await supabase
        .from('nutrition_logs')
        .select('calories, protein_g, carbs_g, fat_g')
        .eq('user_id', userId)
        .eq('log_date', date)
        .maybeSingle();

      setMeals(mealsWithItems);
      setManualTotals({
        calories: nutritionLog?.calories ? String(nutritionLog.calories) : '',
        protein: nutritionLog?.protein_g ? String(nutritionLog.protein_g) : '',
        carbs: nutritionLog?.carbs_g ? String(nutritionLog.carbs_g) : '',
        fat: nutritionLog?.fat_g ? String(nutritionLog.fat_g) : '',
      });

      if (itemRows.length > 0) {
        await syncNutritionLog(userId, date, mealsWithItems);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load nutrition for this day. Make sure the new nutrition tables are created first.',
      );
      setMeals([]);
      setManualTotals({ calories: '', protein: '', carbs: '', fat: '' });
    } finally {
      setLoading(false);
    }
  }

  async function syncNutritionLog(userId: string, date: string, sourceMeals = meals) {
    const totals = sourceMeals.reduce(
      (acc, meal) => {
        const mealTotal = mealTotals(meal);
        acc.calories += mealTotal.calories;
        acc.protein += mealTotal.protein;
        acc.carbs += mealTotal.carbs;
        acc.fat += mealTotal.fat;
        acc.total_price += mealTotal.price;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, total_price: 0 },
    );

    const { error: upsertError } = await supabase.from('nutrition_logs').upsert(
      {
        user_id: userId,
        log_date: date,
        calories: Math.round(totals.calories),
        protein_g: round(totals.protein),
        carbs_g: round(totals.carbs),
        fat_g: round(totals.fat),
        total_price: round(totals.total_price, 2),
      },
      { onConflict: 'user_id,log_date' },
    );

    if (upsertError) throw upsertError;
  }

  async function saveDayTotals() {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const userId = await getUserId();
      await syncNutritionLog(userId, selectedDate, meals);
      setMessage('Nutrition totals synced from meals. Locked in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saving nutrition totals failed.');
    } finally {
      setSaving(false);
    }
  }

  async function saveManualTotals() {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const userId = await getUserId();
      const payload = {
        user_id: userId,
        log_date: selectedDate,
        calories: Math.round(Number(manualTotals.calories || 0)),
        protein_g: round(Number(manualTotals.protein || 0)),
        carbs_g: round(Number(manualTotals.carbs || 0)),
        fat_g: round(Number(manualTotals.fat || 0)),
        total_price: 0,
      };

      const { error: upsertError } = await supabase.from('nutrition_logs').upsert(payload, { onConflict: 'user_id,log_date' });
      if (upsertError) throw upsertError;
      setMessage('Calories and macros saved without meal breakdown.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saving quick calories and macros failed.');
    } finally {
      setSaving(false);
    }
  }

  async function addMeal() {
    if (!newMealName.trim()) return;
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const userId = await getUserId();
      const nextOrder = meals.length + 1;
      const { error: insertError } = await supabase.from('nutrition_meals').insert({
        user_id: userId,
        log_date: selectedDate,
        meal_name: newMealName.trim(),
        meal_key: null,
        meal_order: nextOrder,
        meal_time: null,
        is_default: false,
      });
      if (insertError) throw insertError;
      setNewMealName('');
      setMessage('Custom meal added.');
      await loadDay(selectedDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add custom meal.');
    } finally {
      setSaving(false);
    }
  }

  async function updateMeal(mealId: string, patch: Partial<Pick<MealRow, 'meal_name' | 'meal_time'>>) {
    setMeals((current) =>
      current.map((meal) => (meal.id === mealId ? { ...meal, ...patch } : meal)),
    );

    const { error: updateError } = await supabase.from('nutrition_meals').update(patch).eq('id', mealId);
    if (updateError) {
      setError(updateError.message);
      await loadDay(selectedDate);
    }
  }

  async function deleteMeal(mealId: string) {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const userId = await getUserId();
      await supabase.from('nutrition_meal_items').delete().eq('meal_id', mealId);
      const { error: deleteError } = await supabase.from('nutrition_meals').delete().eq('id', mealId);
      if (deleteError) throw deleteError;
      await loadDay(selectedDate);
      await syncNutritionLog(userId, selectedDate);
      setMessage('Custom meal removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete meal.');
    } finally {
      setSaving(false);
    }
  }

  function openAddFood(mealId: string) {
    setActiveMealId(mealId);
    setIsAddFoodOpen(true);
    setSelectedAmount('100');
    setSelectedProduct(null);
    setSelectedRecentItem(null);
    setBarcodeQuery('');
    setSearchResults([]);
    setSearchQuery('');
    setError(null);
    setMessage(null);
  }

  function closeAddFood() {
    setIsAddFoodOpen(false);
    setActiveMealId(null);
    setSelectedProduct(null);
    setSelectedRecentItem(null);
    setSelectedAmount('100');
    setBarcodeQuery('');
    setSearchQuery('');
    setSearchResults([]);
  }

  async function searchProducts() {
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    setError(null);
    setSelectedProduct(null);
    setSelectedRecentItem(null);

    try {
      const response = await fetch(`/api/kassalapp/products?search=${encodeURIComponent(searchQuery.trim())}&size=50&unique=1&exclude_without_ean=1`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? payload.message ?? 'Search failed.');
      setSearchResults(payload.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Product search failed.');
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function lookupBarcode() {
    if (!barcodeQuery.trim()) return;
    setSearching(true);
    setError(null);
    setSelectedProduct(null);
    setSelectedRecentItem(null);

    try {
      const response = await fetch(`/api/kassalapp/products/ean/${encodeURIComponent(barcodeQuery.trim())}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? payload.message ?? 'Barcode lookup failed.');
      const product = payload.data?.products?.[0] ?? payload.data;
      setSearchResults(product ? [product] : []);
      if (!product) setMessage('No match found for that barcode.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Barcode lookup failed.');
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function addFoodToMeal() {
    if (!activeMealId || (!selectedProduct && !selectedRecentItem)) return;
    const grams = Number(selectedAmount);
    if (!Number.isFinite(grams) || grams <= 0) {
      setError('Pick a valid gram amount before adding the food.');
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const userId = await getUserId();
      const item = selectedProduct
        ? computeItemFromProduct(selectedProduct, grams)
        : computeItemFromRecent(selectedRecentItem as RecentItem, grams);

      const { error: insertError } = await supabase.from('nutrition_meal_items').insert({
        user_id: userId,
        meal_id: activeMealId,
        product_id: selectedProduct?.id ?? selectedRecentItem?.product_id ?? null,
        product_name: item.product_name,
        product_brand: item.product_brand,
        ean: item.ean,
        grams: item.grams,
        calories: item.calories,
        protein_g: item.protein_g,
        carbs_g: item.carbs_g,
        fat_g: item.fat_g,
        line_price: item.line_price,
      });

      if (insertError) throw insertError;
      await loadDay(selectedDate);
      closeAddFood();
      setMessage('Food added to meal.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add food to the meal.');
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(itemId: string) {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const { error: deleteError } = await supabase.from('nutrition_meal_items').delete().eq('id', itemId);
      if (deleteError) throw deleteError;
      await loadDay(selectedDate);
      setMessage('Food removed from meal.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove food item.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="grid-shell">
      <div className="date-controls date-controls-top panel compact-panel">
        <button className="ghost-button" onClick={() => setSelectedDate(addDays(selectedDate, -1))}>
          <ChevronLeft size={16} /> Prev
        </button>

        <label className="field date-field-wrap">
          <CalendarDays size={16} />
          <input
            className="field date-field"
            type="date"
            value={selectedDate}
            onChange={(event) => setSelectedDate(event.target.value)}
          />
        </label>

        <button className="ghost-button" onClick={() => setSelectedDate(addDays(selectedDate, 1))}>
          Next <ChevronRight size={16} />
        </button>
      </div>

      <div className="panel hero-panel">
        <div className="panel-header spaced">
          <div>
            <p className="eyebrow">Nutrition</p>
            <h2>Meal-based tracker</h2>
            <p className="muted">Log meals, search groceries from Kassalapp, and keep calories, macros, and cost tight.</p>
          </div>
          <div className="date-pill">
            <UtensilsCrossed size={16} />
            <span>{subtitle}</span>
          </div>
        </div>
      </div>

      <div className="stats-grid stats-grid-3">
        <div className="metric-card">
          <div className="metric-icon"><Flame size={18} /></div>
          <div>
            <p className="metric-label">Day calories</p>
            <h3>{Math.round(displayTotals.calories)}</h3>
            <p className="muted">{hasMealItems ? 'Summed from meal items' : 'Quick calories entry'}</p>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon"><UtensilsCrossed size={18} /></div>
          <div>
            <p className="metric-label">Macros</p>
            <h3>{round(displayTotals.protein)} / {round(displayTotals.carbs)} / {round(displayTotals.fat)}g</h3>
            <p className="muted">Protein / carbs / fat</p>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon"><Wallet size={18} /></div>
          <div>
            <p className="metric-label">Day price</p>
            <h3>{formatCurrency(displayTotals.price)}</h3>
            <p className="muted">{hasMealItems ? 'Estimated from current product prices' : 'Price hidden for quick entry'}</p>
          </div>
        </div>
      </div>

      <div className="panel compact-panel">
        <div className="panel-header spaced">
          <div>
            <p className="eyebrow">Optional</p>
            <h3>Quick calories and macros</h3>
            <p className="muted">Use this when you track food in another app and only want the totals here.</p>
          </div>
          <button className="ghost-button" onClick={() => setManualEntryOpen((current) => !current)}>
            {manualEntryOpen ? 'Hide quick entry' : 'Enter calories + macros only'}
          </button>
        </div>

        {manualEntryOpen ? (
          <div className="manual-entry-block">
            <div className="form-grid">
              <label className="field-group">
                <span>Calories</span>
                <input className="field" type="number" min="0" value={manualTotals.calories} onChange={(event) => setManualTotals((current) => ({ ...current, calories: event.target.value }))} />
              </label>
              <label className="field-group">
                <span>Protein (g)</span>
                <input className="field" type="number" min="0" step="0.1" value={manualTotals.protein} onChange={(event) => setManualTotals((current) => ({ ...current, protein: event.target.value }))} />
              </label>
              <label className="field-group">
                <span>Carbs (g)</span>
                <input className="field" type="number" min="0" step="0.1" value={manualTotals.carbs} onChange={(event) => setManualTotals((current) => ({ ...current, carbs: event.target.value }))} />
              </label>
              <label className="field-group">
                <span>Fat (g)</span>
                <input className="field" type="number" min="0" step="0.1" value={manualTotals.fat} onChange={(event) => setManualTotals((current) => ({ ...current, fat: event.target.value }))} />
              </label>
            </div>
            <div className="goal-action-row">
              <button className="secondary-button" onClick={saveManualTotals} disabled={saving}>
                Save quick totals
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="two-col-grid nutrition-builder-grid nutrition-builder-grid-single">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Meals</p>
              <h3>Daily meals</h3>
              <p className="muted">Default meals are created automatically. Add custom ones when needed.</p>
            </div>
          </div>

          <div className="inline-form-row meal-add-row">
            <input
              className="field"
              placeholder="Add custom meal name"
              value={newMealName}
              onChange={(event) => setNewMealName(event.target.value)}
            />
            <button className="ghost-button" onClick={addMeal} disabled={saving || !newMealName.trim()}>
              <Plus size={16} />
              Add meal
            </button>
          </div>

          <div className="meal-stack">
            {meals.map((meal) => {
              const totals = mealTotals(meal);
              return (
                <div className="meal-card" key={meal.id}>
                  <div className="meal-card-head">
                    <div className="meal-title-block">
                      <input
                        className="field meal-name-input"
                        value={meal.meal_name}
                        onChange={(event) => updateMeal(meal.id, { meal_name: event.target.value })}
                      />
                      <label className="meal-time-field">
                        <Clock3 size={14} />
                        <input
                          className="field time-field"
                          type="time"
                          value={meal.meal_time ?? ''}
                          onChange={(event) => updateMeal(meal.id, { meal_time: event.target.value || null })}
                        />
                      </label>
                    </div>
                    {!meal.is_default ? (
                      <button className="icon-button" onClick={() => deleteMeal(meal.id)} aria-label="Delete meal">
                        <Trash2 size={16} />
                      </button>
                    ) : null}
                  </div>

                  <div className="meal-summary-strip">
                    <span>{Math.round(totals.calories)} kcal</span>
                    <span>P {round(totals.protein)}g</span>
                    <span>C {round(totals.carbs)}g</span>
                    <span>F {round(totals.fat)}g</span>
                    <span>{formatCurrency(totals.price)}</span>
                  </div>

                  <div className="meal-item-list">
                    {meal.items.length === 0 ? (
                      <div className="empty-state-card compact-empty">
                        <p className="muted">No food in this meal yet.</p>
                      </div>
                    ) : (
                      meal.items.map((item) => (
                        <div className="meal-item-row" key={item.id}>
                          <div>
                            <strong>{item.product_name}</strong>
                            <p className="muted">{item.product_brand ?? 'Unknown brand'} • {round(item.grams)}g</p>
                            <p className="muted">{Math.round(item.calories)} kcal • P {round(item.protein_g)} • C {round(item.carbs_g)} • F {round(item.fat_g)}</p>
                          </div>
                          <div className="meal-item-actions">
                            <span>{formatCurrency(item.line_price)}</span>
                            <button className="icon-button" onClick={() => removeItem(item.id)} aria-label="Remove item">
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <button className="primary-button add-food-inline-button" onClick={() => openAddFood(meal.id)}>
                    <Plus size={16} />
                    Add food
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {isAddFoodOpen ? (
        <div className="overlay-shell" role="dialog" aria-modal="true">
          <div className="panel add-food-modal">
            <div className="panel-header spaced compact-header">
              <div>
                <p className="eyebrow">Add food</p>
                <h3>{activeMeal ? `Add to ${activeMeal.meal_name}` : 'Add to meal'}</h3>
                <p className="muted">Recent foods stay visible while you type. Hit search when you want up to 50 Kassalapp results in the scroll list.</p>
              </div>
              <button className="icon-button" onClick={closeAddFood} aria-label="Close add food modal">
                <X size={16} />
              </button>
            </div>

            <div className="nutrition-search-block">
              <div className="inline-form-row">
                <input
                  className="field"
                  placeholder="Search food, like cottage cheese or havregryn"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
                <button className="primary-button" onClick={searchProducts} disabled={searching || searchQuery.trim().length < 2}>
                  <Search size={16} />
                  {searching ? 'Searching…' : 'Search 50'}
                </button>
              </div>

              <div className="inline-form-row">
                <input
                  className="field"
                  placeholder="Scan or paste barcode / EAN"
                  value={barcodeQuery}
                  onChange={(event) => setBarcodeQuery(event.target.value)}
                />
                <button className="ghost-button" onClick={lookupBarcode} disabled={searching || !barcodeQuery.trim()}>
                  <Barcode size={16} />
                  Lookup barcode
                </button>
              </div>
            </div>

            <div className="form-grid nutrition-add-grid">
              <label className="field-group">
                <span>Amount (g)</span>
                <input
                  className="field"
                  type="number"
                  min="1"
                  value={selectedAmount}
                  onChange={(event) => setSelectedAmount(event.target.value)}
                />
              </label>
            </div>

            <div className="search-results-list modal-results-list" role="listbox" aria-label="Food results">
              {displayResults === 'search' ? (
                searchResults.length === 0 ? (
                  <div className="empty-state-card">
                    <p className="muted">No products found from Kassalapp for that search.</p>
                  </div>
                ) : (
                  searchResults.map((product) => {
                    const nutrition = extractNutritionPer100(product.nutrition);
                    const active = selectedProduct?.id === product.id;
                    const preview = computeItemFromProduct(product, Number(selectedAmount) || 100);
                    return (
                      <button
                        type="button"
                        key={`${product.id}-${product.ean ?? product.name}`}
                        className={`search-result-card ${active ? 'search-result-card-active' : ''}`}
                        onClick={() => {
                          setSelectedProduct(product);
                          setSelectedRecentItem(null);
                        }}
                      >
                        <div>
                          <h4>{product.name}</h4>
                          <p className="muted">{product.brand ?? product.vendor ?? 'Unknown brand'}{product.ean ? ` • EAN ${product.ean}` : ''}</p>
                          <p className="muted">{nutrition.calories || 0} kcal • P {nutrition.protein || 0} • C {nutrition.carbs || 0} • F {nutrition.fat || 0} per 100g</p>
                        </div>
                        <div className="search-result-meta search-result-meta-stack">
                          <span>{product.current_price ? formatCurrency(product.current_price) : 'No price'}</span>
                          <span>{formatCurrency(preview.line_price)} @ {selectedAmount || '100'}g</span>
                        </div>
                      </button>
                    );
                  })
                )
              ) : filteredRecentItems.length === 0 ? (
                <div className="empty-state-card">
                  <p className="muted">No recent foods yet. Add something once and it’ll show up here.</p>
                </div>
              ) : (
                filteredRecentItems.map((item) => {
                  const active = selectedRecentItem?.key === item.key;
                  const preview = computeItemFromRecent(item, Number(selectedAmount) || 100);
                  return (
                    <button
                      type="button"
                      key={item.key}
                      className={`search-result-card ${active ? 'search-result-card-active' : ''}`}
                      onClick={() => {
                        setSelectedRecentItem(item);
                        setSelectedProduct(null);
                      }}
                    >
                      <div>
                        <h4>{item.product_name}</h4>
                        <p className="muted">{item.product_brand ?? 'Unknown brand'}{item.ean ? ` • EAN ${item.ean}` : ''}</p>
                        <p className="muted">Recent item • filtered from your log</p>
                      </div>
                      <div className="search-result-meta search-result-meta-stack">
                        <span>{Math.round(preview.calories)} kcal</span>
                        <span>{formatCurrency(preview.line_price)} @ {selectedAmount || '100'}g</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {(selectedProduct || selectedRecentItem) ? (
              <div className="selected-food-card">
                <strong>{selectedProduct?.name ?? selectedRecentItem?.product_name}</strong>
                <p className="muted">
                  {selectedProduct
                    ? `${selectedProduct.brand ?? selectedProduct.vendor ?? 'Unknown brand'} • ${selectedProduct.current_price ? formatCurrency(selectedProduct.current_price) : 'No current price'}`
                    : `${selectedRecentItem?.product_brand ?? 'Unknown brand'} • from your recent log`}
                </p>
                <p className="muted">
                  Preview for {selectedAmount || '100'}g: {Math.round((selectedProduct ? computeItemFromProduct(selectedProduct, Number(selectedAmount) || 100) : computeItemFromRecent(selectedRecentItem as RecentItem, Number(selectedAmount) || 100)).calories)} kcal • {formatCurrency((selectedProduct ? computeItemFromProduct(selectedProduct, Number(selectedAmount) || 100) : computeItemFromRecent(selectedRecentItem as RecentItem, Number(selectedAmount) || 100)).line_price)}
                </p>
              </div>
            ) : null}

            <div className="modal-actions-row">
              <button className="ghost-button" onClick={() => setSearchResults([])}>
                Show recent instead
              </button>
              <button className="primary-button save-button" onClick={addFoodToMeal} disabled={saving || (!selectedProduct && !selectedRecentItem)}>
                <Plus size={16} />
                Add to {activeMeal?.meal_name ?? 'meal'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="panel footer-panel">
        <div>
          <p className="eyebrow">Database sync</p>
          <p className="muted">The daily nutrition total saved to the database is the sum of all meal items for this date.</p>
          {message ? <p className="success-text">{message}</p> : null}
          {error ? <p className="error-text">{error}</p> : null}
        </div>
        <button className="primary-button save-button" disabled={saving || loading} onClick={saveDayTotals}>
          <Save size={16} />
          {saving ? 'Saving…' : 'Sync day totals'}
        </button>
      </div>
    </section>
  );
}
