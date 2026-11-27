import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { Recipe, Category, CookStatus } from '@/data/types';
import { SEED_RECIPES } from '@/data/seedRecipes';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

const STORAGE_KEY = 'my-culinary-journey-recipes';
const VERSION_KEY = 'my-culinary-journey-version';
const BACKUP_KEY = 'my-culinary-journey-backup';
export const STORAGE_VERSION = 1;

function loadRecipes(): Recipe[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) {
        localStorage.setItem(VERSION_KEY, String(STORAGE_VERSION));
        return parsed as Recipe[];
      }
    }
  } catch (err) {
    console.error('Could not read saved recipes, trying backup:', err);
    try {
      const backup = localStorage.getItem(BACKUP_KEY);
      if (backup) {
        const parsed = JSON.parse(backup);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as Recipe[];
      }
    } catch (backupErr) {
      console.error('Backup unreadable:', backupErr);
    }
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_RECIPES));
    localStorage.setItem(VERSION_KEY, String(STORAGE_VERSION));
  } catch (err) {
    console.error('Could not seed recipe storage:', err);
  }
  return SEED_RECIPES;
}

function isValidRecipe(r: unknown): r is Recipe {
  const rec = r as Partial<Recipe>;
  return !!rec && typeof rec.title === 'string' && Array.isArray(rec.ingredients) && Array.isArray(rec.instructions);
}

type StatusFilter = 'all' | 'favourites' | 'cooked' | 'want-to-cook';

const TABLE = 'recipes';

function toRow(r: Recipe, userId: string) {
  return { id: r.id, user_id: userId, data: r as unknown as Json, updated_at: new Date().toISOString() };
}

export function useRecipes(userId: string) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<Category | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const recipesRef = useRef<Recipe[]>([]);
  recipesRef.current = recipes;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase.from(TABLE).select('data, created_at').order('created_at', { ascending: false });
      if (cancelled) return;
      if (error) {
        console.error('Load failed:', error);
        toast.error('Could not load your recipes. Please refresh.');
        setLoading(false);
        return;
      }
      let list = (data ?? []).map(row => row.data as unknown as Recipe).filter(isValidRecipe);
      if (list.length === 0) {
        // First sign-in: move this device's saved recipes into the account
        const local = loadRecipes();
        if (local.length > 0) {
          const { error: upErr } = await supabase.from(TABLE).upsert(local.map(r => toRow(r, userId)));
          if (upErr) {
            console.error('Initial upload failed:', upErr);
            toast.error('Could not copy this device\'s recipes to your account.');
          } else {
            list = local;
            toast.success(`Saved ${local.length} recipe${local.length === 1 ? '' : 's'} from this device to your account.`);
          }
        }
      }
      if (!cancelled) {
        setRecipes(list);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const persist = useCallback(async (recipe: Recipe) => {
    const { error } = await supabase.from(TABLE).upsert(toRow(recipe, userId));
    if (error) {
      console.error('Save failed:', error);
      toast.error('Could not save that recipe. Check your connection and try again.');
    }
  }, [userId]);

  const addRecipe = useCallback((recipe: Omit<Recipe, 'id'>) => {
    const newRecipe: Recipe = { ...recipe, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    setRecipes(prev => [newRecipe, ...prev]);
    persist(newRecipe);
    return newRecipe;
  }, [persist]);

  const updateRecipe = useCallback((recipe: Recipe) => {
    setRecipes(prev => prev.map(r => r.id === recipe.id ? recipe : r));
    persist(recipe);
  }, [persist]);

  const deleteRecipe = useCallback((id: string) => {
    setRecipes(prev => prev.filter(r => r.id !== id));
    supabase.from(TABLE).delete().eq('id', id).then(({ error }) => {
      if (error) {
        console.error('Delete failed:', error);
        toast.error('Could not delete that recipe.');
      }
    });
  }, []);

  const patchRecipe = useCallback((id: string, change: (r: Recipe) => Recipe) => {
    const current = recipesRef.current.find(r => r.id === id);
    if (!current) return;
    const next = change(current);
    setRecipes(prev => prev.map(r => r.id === id ? next : r));
    persist(next);
  }, [persist]);

  const toggleFavourite = useCallback((id: string) => {
    patchRecipe(id, r => ({ ...r, favourite: !r.favourite }));
  }, [patchRecipe]);

  const setCookStatus = useCallback((id: string, status: CookStatus) => {
    patchRecipe(id, r => ({
      ...r,
      cookStatus: r.cookStatus === status ? 'none' : status,
      cookedAt: status === 'cooked' ? new Date().toISOString() : r.cookedAt,
    }));
  }, [patchRecipe]);

  const filtered = useMemo(() => {
    let result = recipes;
    if (categoryFilter !== 'all') {
      result = result.filter(r => r.category === categoryFilter);
    }
    if (statusFilter === 'favourites') {
      result = result.filter(r => r.favourite);
    } else if (statusFilter === 'cooked') {
      result = result.filter(r => r.cookStatus === 'cooked');
    } else if (statusFilter === 'want-to-cook') {
      result = result.filter(r => r.cookStatus === 'want-to-cook');
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(r =>
        r.title.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q) ||
        r.ingredients.some(i => i.name.toLowerCase().includes(q))
      );
    }
    return result;
  }, [recipes, search, categoryFilter, statusFilter]);

  const stats = useMemo(() => ({
    total: recipes.length,
    countries: new Set(recipes.map(r => r.country)).size,
  }), [recipes]);

  return {
    recipes, filtered, addRecipe, updateRecipe, deleteRecipe,
    toggleFavourite, setCookStatus,
    loading,
    search, setSearch, categoryFilter, setCategoryFilter,
    statusFilter, setStatusFilter,
    stats,
  };
}
