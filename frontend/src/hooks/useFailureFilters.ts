import { useState, useMemo, useCallback } from 'react';
import type { FailureRecord } from '@/types';

export interface FailureFilters {
  errorType: FailureRecord['errorType'] | 'all';
  taskName?: string;
  activeOnly: boolean;
  searchQuery?: string;
}

const DEFAULT_FILTERS: FailureFilters = {
  errorType: 'all',
  taskName: undefined,
  activeOnly: false,
  searchQuery: undefined,
};

export interface UseFailureFiltersResult {
  filters: FailureFilters;
  setFilters: (filters: Partial<FailureFilters>) => void;
  setErrorType: (errorType: FailureFilters['errorType']) => void;
  setTaskName: (taskName: string | undefined) => void;
  toggleActiveOnly: () => void;
  setSearchQuery: (query: string | undefined) => void;
  resetFilters: () => void;
  filteredFailures: FailureRecord[];
  groupedFailures: Record<string, FailureRecord[]>;
  filteredCount: number;
  uniqueTaskCount: number;
  hasActiveFilters: boolean;
}

export function useFailureFilters(
  failures: FailureRecord[]
): UseFailureFiltersResult {
  const [filters, setFiltersState] = useState<FailureFilters>(DEFAULT_FILTERS);

  const setFilters = useCallback((newFilters: Partial<FailureFilters>): void => {
    setFiltersState((prev) => ({ ...prev, ...newFilters }));
  }, []);

  const setErrorType = useCallback((errorType: FailureFilters['errorType']): void => {
    setFiltersState((prev) => ({ ...prev, errorType }));
  }, []);

  const setTaskName = useCallback((taskName: string | undefined): void => {
    setFiltersState((prev) => ({ ...prev, taskName }));
  }, []);

  const toggleActiveOnly = useCallback((): void => {
    setFiltersState((prev) => ({ ...prev, activeOnly: !prev.activeOnly }));
  }, []);

  const setSearchQuery = useCallback((searchQuery: string | undefined): void => {
    setFiltersState((prev) => ({ ...prev, searchQuery }));
  }, []);

  const resetFilters = useCallback((): void => {
    setFiltersState(DEFAULT_FILTERS);
  }, []);

  const filteredFailures = useMemo((): FailureRecord[] => {
    return failures.filter((failure) => {
      if (filters.errorType !== 'all' && failure.errorType !== filters.errorType) {
        return false;
      }

      if (
        filters.taskName &&
        !failure.taskName.toLowerCase().includes(filters.taskName.toLowerCase())
      ) {
        return false;
      }

      if (filters.activeOnly && failure.dismissed) {
        return false;
      }

      if (filters.searchQuery) {
        const query = filters.searchQuery.toLowerCase();
        const taskNameMatch = failure.taskName.toLowerCase().includes(query);
        const errorMessageMatch = String(
          failure.context?.errorMessage || ''
        ).toLowerCase().includes(query);
        const urlMatch = String(failure.context?.url || '').toLowerCase().includes(query);
        const selectorMatch = String(
          failure.context?.selector || ''
        ).toLowerCase().includes(query);

        if (!taskNameMatch && !errorMessageMatch && !urlMatch && !selectorMatch) {
          return false;
        }
      }

      return true;
    });
  }, [failures, filters]);

  const groupedFailures = useMemo((): Record<string, FailureRecord[]> => {
    return filteredFailures.reduce((acc, failure) => {
      if (!acc[failure.taskName]) {
        acc[failure.taskName] = [];
      }
      acc[failure.taskName].push(failure);
      return acc;
    }, {} as Record<string, FailureRecord[]>);
  }, [filteredFailures]);

  const filteredCount = useMemo(() => filteredFailures.length, [filteredFailures]);

  const uniqueTaskCount = useMemo(() => Object.keys(groupedFailures).length, [groupedFailures]);

  const hasActiveFilters = useMemo(() => {
    return (
      filters.errorType !== 'all' ||
      !!filters.taskName ||
      filters.activeOnly ||
      !!filters.searchQuery
    );
  }, [filters]);

  return {
    filters,
    setFilters,
    setErrorType,
    setTaskName,
    toggleActiveOnly,
    setSearchQuery,
    resetFilters,
    filteredFailures,
    groupedFailures,
    filteredCount,
    uniqueTaskCount,
    hasActiveFilters,
  };
}

export function useFailureFiltersWithSort(failures: FailureRecord[]) {
  const baseFilters = useFailureFilters(failures);

  const [sortOrder, setSortOrder] = useState<'recent' | 'oldest' | 'count'>('recent');

  const sortedGroupedFailures = useMemo(() => {
    const entries = Object.entries(baseFilters.groupedFailures);

    switch (sortOrder) {
      case 'recent':
        return entries.sort(([, a], [, b]) => {
          const aLatest = Math.max(...a.map((f) => new Date(f.lastSeen).getTime()));
          const bLatest = Math.max(...b.map((f) => new Date(f.lastSeen).getTime()));
          return bLatest - aLatest;
        });
      case 'oldest':
        return entries.sort(([, a], [, b]) => {
          const aOldest = Math.min(...a.map((f) => new Date(f.timestamp).getTime()));
          const bOldest = Math.min(...b.map((f) => new Date(f.timestamp).getTime()));
          return aOldest - bOldest;
        });
      case 'count':
        return entries.sort(([, a], [, b]) => {
          const aCount = a.reduce((sum, f) => sum + f.count, 0);
          const bCount = b.reduce((sum, f) => sum + f.count, 0);
          return bCount - aCount;
        });
      default:
        return entries;
    }
  }, [baseFilters.groupedFailures, sortOrder]);

  return {
    ...baseFilters,
    sortOrder,
    setSortOrder,
    sortedGroupedFailures,
  };
}
