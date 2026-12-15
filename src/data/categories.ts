import type { CategoryId, CategoryMeta } from '../types/subscription';

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  entertainment: {
    id: 'entertainment',
    label: 'Streaming & TV',
    icon: 'film-outline',
    color: '#FF3B30',
  },
  music: {
    id: 'music',
    label: 'Music & Audio',
    icon: 'musical-notes-outline',
    color: '#FF2D55',
  },
  ai_productivity: {
    id: 'ai_productivity',
    label: 'AI & Work',
    icon: 'sparkles-outline',
    color: '#5856D6',
  },
  cloud_tech: {
    id: 'cloud_tech',
    label: 'Cloud & Tech',
    icon: 'cloud-outline',
    color: '#007AFF',
  },
  gaming: {
    id: 'gaming',
    label: 'Gaming',
    icon: 'game-controller-outline',
    color: '#AF52DE',
  },
  fitness_health: {
    id: 'fitness_health',
    label: 'Health & Fitness',
    icon: 'fitness-outline',
    color: '#FF9500',
  },
  news_learning: {
    id: 'news_learning',
    label: 'News & Learning',
    icon: 'book-outline',
    color: '#A2845E',
  },
  utilities: {
    id: 'utilities',
    label: 'Security & Utilities',
    icon: 'shield-checkmark-outline',
    color: '#30B0C7',
  },
  other: {
    id: 'other',
    label: 'Other',
    icon: 'apps-outline',
    color: '#8E8E93',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = Object.values(CATEGORIES);
