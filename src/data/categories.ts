import type { CategoryId, CategoryMeta } from '../types/subscription';

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  entertainment: {
    id: 'entertainment',
    label: 'Streaming & TV',
    icon: 'film-outline',
    color: '#EF4444',
  },
  music: {
    id: 'music',
    label: 'Music & Audio',
    icon: 'musical-notes-outline',
    color: '#10B981',
  },
  ai_productivity: {
    id: 'ai_productivity',
    label: 'AI & Work',
    icon: 'sparkles-outline',
    color: '#6366F1',
  },
  cloud_tech: {
    id: 'cloud_tech',
    label: 'Cloud & Tech',
    icon: 'cloud-outline',
    color: '#0EA5E9',
  },
  gaming: {
    id: 'gaming',
    label: 'Gaming',
    icon: 'game-controller-outline',
    color: '#8B5CF6',
  },
  fitness_health: {
    id: 'fitness_health',
    label: 'Health & Fitness',
    icon: 'fitness-outline',
    color: '#F59E0B',
  },
  news_learning: {
    id: 'news_learning',
    label: 'News & Learning',
    icon: 'book-outline',
    color: '#EC4899',
  },
  utilities: {
    id: 'utilities',
    label: 'Security & Utilities',
    icon: 'shield-checkmark-outline',
    color: '#14B8A6',
  },
  other: {
    id: 'other',
    label: 'Other',
    icon: 'apps-outline',
    color: '#64748B',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = Object.values(CATEGORIES);
