import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { AppState, UserProfile, Transaction, Category, ChatMessage, CurrencyCode } from './types';
import { supabase } from './supabase';

const DEMO_STORAGE_KEY = 'pocketpilot_demo_state_v1';

export const DEMO_USER_ID = 'demo-local-user';

function createInitialDemoState(): AppState {
  const now = Date.now();
  const day = 86400000;
  const user: UserProfile = {
    id: DEMO_USER_ID,
    fullName: 'Nissi Grace (Demo)',
    username: 'nissigrace',
    nationality: 'India',
    currencyCode: 'INR',
    monthlyIncome: 45000,
    savingsTarget: 15000,
    financialGoal: 'Emergency & Cloud Compute Fund',
    goalDeadlineDate: new Date(now + 120 * day).toISOString(),
    darkMode: true,
    onboardingComplete: true,
    createdAt: new Date(now - 20 * day).toISOString(),
  };

  const transactions: Transaction[] = [
    { id: 'tx-1', amount: 1850, category: 'education', description: 'Cloud GPU & ML Course Credits', date: new Date(now - 0.3 * day).toISOString(), type: 'expense', currencyCode: 'INR' },
    { id: 'tx-2', amount: 640, category: 'food', description: 'Campus Dining & Coffee', date: new Date(now - 0.8 * day).toISOString(), type: 'expense', currencyCode: 'INR' },
    { id: 'tx-3', amount: 2400, category: 'bills', description: 'Fiber Internet & Utilities', date: new Date(now - 2 * day).toISOString(), type: 'expense', currencyCode: 'INR' },
    { id: 'tx-4', amount: 920, category: 'transport', description: 'Metro & Intercity Rail Pass', date: new Date(now - 4 * day).toISOString(), type: 'expense', currencyCode: 'INR' },
    { id: 'tx-5', amount: 3100, category: 'shopping', description: 'Mechanical Keyboard & USB-C Hub', date: new Date(now - 6 * day).toISOString(), type: 'expense', currencyCode: 'INR' },
    { id: 'tx-6', amount: 750, category: 'health', description: 'Pharmacy & Wellness', date: new Date(now - 9 * day).toISOString(), type: 'expense', currencyCode: 'INR' },
  ];

  return { user, transactions, chatHistory: [], isAuthenticated: true };
}

type Action =
  | { type: 'LOGIN'; user: UserProfile }
  | { type: 'HYDRATE_DEMO'; payload: AppState }
  | { type: 'LOGOUT' }
  | { type: 'UPDATE_PROFILE'; updates: Partial<UserProfile> }
  | { type: 'SET_TRANSACTIONS'; transactions: Transaction[] }
  | { type: 'ADD_TRANSACTION'; transaction: Transaction }
  | { type: 'DELETE_TRANSACTION'; id: string }
  | { type: 'SET_CHAT_HISTORY'; history: ChatMessage[] }
  | { type: 'ADD_CHAT_MESSAGE'; message: ChatMessage }
  | { type: 'SET_DARK_MODE'; enabled: boolean };

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'LOGIN':
      return { ...state, user: action.user, isAuthenticated: true };
    case 'HYDRATE_DEMO':
      return { ...action.payload, isAuthenticated: true };
    case 'LOGOUT':
      localStorage.removeItem(DEMO_STORAGE_KEY);
      return { user: null, transactions: [], chatHistory: [], isAuthenticated: false };
    case 'UPDATE_PROFILE':
      return { ...state, user: state.user ? { ...state.user, ...action.updates } : null };
    case 'SET_TRANSACTIONS':
      return { ...state, transactions: action.transactions };
    case 'ADD_TRANSACTION':
      return { ...state, transactions: [action.transaction, ...state.transactions] };
    case 'DELETE_TRANSACTION':
      return { ...state, transactions: state.transactions.filter(t => t.id !== action.id) };
    case 'SET_CHAT_HISTORY':
      return { ...state, chatHistory: action.history };
    case 'ADD_CHAT_MESSAGE':
      return { ...state, chatHistory: [...state.chatHistory, action.message] };
    case 'SET_DARK_MODE':
      return { ...state, user: state.user ? { ...state.user, darkMode: action.enabled } : null };
    default:
      return state;
  }
}

interface StoreContextType {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  totalExpenses: number;
  totalIncome: number;
  remainingBalance: number;
  savingsAmount: number;
  goalProgress: number;
  dailySpendingLimit: number;
  categoryTotals: Record<Category, number>;
  todayExpenses: number;
  isOverspending: boolean;
  usableAmount: number;
  currency: CurrencyCode;
  isDemo: boolean;
  startDemoSession: () => void;
  syncData: () => Promise<void>;
}

const StoreContext = createContext<StoreContextType | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { user: null, transactions: [], chatHistory: [], isAuthenticated: false });

  const isDemo = state.user?.id === DEMO_USER_ID;

  const startDemoSession = useCallback(() => {
    try {
      const saved = localStorage.getItem(DEMO_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.user?.id === DEMO_USER_ID) {
          dispatch({ type: 'HYDRATE_DEMO', payload: parsed });
          return;
        }
      }
    } catch { /* ignore storage errors */ }
    const fresh = createInitialDemoState();
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
    dispatch({ type: 'HYDRATE_DEMO', payload: fresh });
  }, []);

  // Persist demo updates automatically
  useEffect(() => {
    if (state.user?.id === DEMO_USER_ID) {
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
      } catch { /* ignore storage errors */ }
    }
  }, [state]);

  const syncData = useCallback(async () => {
    try {
      const saved = localStorage.getItem(DEMO_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.user?.id === DEMO_USER_ID) {
          dispatch({ type: 'HYDRATE_DEMO', payload: parsed });
          return;
        }
      }
    } catch { /* ignore storage errors */ }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    if (profile) {
      dispatch({
        type: 'LOGIN',
        user: {
          id: profile.id,
          fullName: profile.full_name,
          username: profile.username,
          nationality: profile.nationality || 'India',
          monthlyIncome: Number(profile.monthly_income),
          savingsTarget: Number(profile.savings_target),
          currencyCode: profile.currency_code as CurrencyCode,
          financialGoal: profile.financial_goal,
          goalDeadlineDate: profile.goal_deadline_date,
          darkMode: profile.dark_mode,
          onboardingComplete: profile.onboarding_complete,
          createdAt: profile.created_at,
        },
      });
    }

    const { data: txs } = await supabase.from('transactions').select('*').eq('user_id', user.id).order('date', { ascending: false });
    if (txs) {
      dispatch({
        type: 'SET_TRANSACTIONS',
        transactions: txs.map(t => ({
          id: t.id,
          amount: Number(t.amount),
          category: t.category as Category,
          description: t.description,
          date: t.date,
          type: t.type as Transaction['type'],
          currencyCode: t.currency_code as CurrencyCode,
          note: t.note,
        })),
      });
    }

    const { data: chats } = await supabase.from('chat_messages').select('*').eq('user_id', user.id).order('timestamp', { ascending: true });
    if (chats) {
      dispatch({
        type: 'SET_CHAT_HISTORY',
        history: chats.map(c => ({
          id: c.id,
          message: c.message,
          isUser: c.is_user,
          timestamp: c.timestamp,
          sessionId: c.session_id,
        })),
      });
    }
  }, []);

  useEffect(() => {
    syncData();
  }, [syncData]);

  useEffect(() => {
    if (state.user?.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [state.user?.darkMode]);

  const currency: CurrencyCode = state.user?.currencyCode || 'USD';
  const currentMonthTransactions = state.transactions.filter(t => {
    const d = new Date(t.date);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const totalExpenses = currentMonthTransactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
  const totalIncome = state.user?.monthlyIncome || 0;
  const remainingBalance = totalIncome - totalExpenses;
  const savingsTarget = state.user?.savingsTarget || 0;
  const usableAmount = totalIncome - savingsTarget;
  const effectiveSavings = Math.max(0, remainingBalance);
  const goalProgress = savingsTarget > 0 ? Math.min(100, (effectiveSavings / savingsTarget) * 100) : 0;

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate() + 1;
  const spendableBudget = Math.max(0, usableAmount - totalExpenses);
  const dailySpendingLimit = daysLeft > 0 ? spendableBudget / daysLeft : 0;

  const categoryTotals = currentMonthTransactions.filter(t => t.type === 'expense').reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount;
    return acc;
  }, {} as Record<Category, number>);

  const today = new Date().toDateString();
  const todayExpenses = currentMonthTransactions.filter(t => t.type === 'expense' && new Date(t.date).toDateString() === today).reduce((sum, t) => sum + t.amount, 0);
  const isOverspending = todayExpenses > dailySpendingLimit && dailySpendingLimit > 0;

  const value: StoreContextType = {
    state, dispatch, totalExpenses, totalIncome, remainingBalance,
    savingsAmount: effectiveSavings, goalProgress, dailySpendingLimit,
    categoryTotals, todayExpenses, isOverspending, usableAmount, currency,
    isDemo, startDemoSession, syncData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
