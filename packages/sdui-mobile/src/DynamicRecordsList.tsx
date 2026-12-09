import React from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import type { DataTableResponse } from '@issonujha/sdui-core';
import { ClaudeRecordCard } from './ClaudeRecordCard.js';

export interface DynamicRecordsListProps<T> {
  data: DataTableResponse<T> | T[];
  refreshing?: boolean;
  onRefresh?: () => void;
  onLoadMore?: () => void;
  onCardPress?: (item: T) => void;
  onPrimaryAction?: (item: T) => void;
  emptyLabel?: string;
  renderItem?: ({ item, index }: { item: T; index: number }) => React.ReactElement | null;
  keyExtractor?: (item: T, index: number) => string;
  contentContainerStyle?: ViewStyle;
  ListEmptyComponent?: React.ReactElement | null;
  ListHeaderComponent?: React.ReactElement | null;
  tintColor?: string;
  activeFilters?: Record<string, unknown>;
  filterLabels?: Record<string, string>;
  onClearFilter?: (key: string) => void;
  onClearAllFilters?: () => void;
  onOpenFilters?: () => void;
  sortLabel?: string;
  onOpenSort?: () => void;
  primaryColor?: string;
}

function isFilterActiveVal(v: unknown): boolean {
  if (v === null || v === undefined || v === '' || v === 'ALL' || v === 'all') return false;
  if (Array.isArray(v) && v.length === 0) return false;
  return true;
}

/**
 * Renders the content of a DataTableResponse or record array as a FlatList.
 * Pagination state is owned by the host; this component only signals `onLoadMore` when the end is reached.
 */
export function DynamicRecordsList<T extends { id?: string | number }>({
  data,
  refreshing,
  onRefresh,
  onLoadMore,
  onCardPress,
  onPrimaryAction,
  emptyLabel = 'No records',
  renderItem,
  keyExtractor,
  contentContainerStyle,
  ListEmptyComponent,
  ListHeaderComponent,
  tintColor,
  activeFilters,
  filterLabels,
  onClearFilter,
  onClearAllFilters,
  onOpenFilters,
  sortLabel,
  onOpenSort,
  primaryColor = '#4F46E5',
}: DynamicRecordsListProps<T>) {
  const items: T[] = Array.isArray(data) ? data : (data as DataTableResponse<T>)?.content ?? [];
  const activeFilterEntries = activeFilters
    ? Object.entries(activeFilters).filter(([_, v]) => isFilterActiveVal(v))
    : [];
  const showToolbar = Boolean(onOpenFilters || onOpenSort || activeFilterEntries.length > 0);

  return (
    <View style={{ flex: 1 }}>
      {showToolbar && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.toolbarScroll}
          contentContainerStyle={styles.toolbarContent}
        >
          {onOpenFilters && (
            <TouchableOpacity
              onPress={onOpenFilters}
              style={[
                styles.actionChip,
                {
                  borderColor: activeFilterEntries.length > 0 ? primaryColor : '#CBD5E1',
                  backgroundColor: activeFilterEntries.length > 0 ? `${primaryColor}14` : '#FFFFFF',
                },
              ]}
            >
              <Text style={[styles.actionChipText, { color: activeFilterEntries.length > 0 ? primaryColor : '#334155' }]}>
                Filters{activeFilterEntries.length > 0 ? ` (${activeFilterEntries.length})` : ''}
              </Text>
            </TouchableOpacity>
          )}
          {onOpenSort && (
            <TouchableOpacity onPress={onOpenSort} style={styles.actionChip}>
              <Text style={styles.actionChipText}>{sortLabel || 'Sort'}</Text>
            </TouchableOpacity>
          )}
          {activeFilterEntries.map(([key, val]) => {
            const label = filterLabels?.[key] || key;
            const displayVal = Array.isArray(val) ? val.join(', ') : String(val);
            return (
              <TouchableOpacity
                key={key}
                onPress={() => onClearFilter?.(key)}
                style={[styles.filterChip, { borderColor: `${primaryColor}40`, backgroundColor: `${primaryColor}12` }]}
              >
                <Text style={[styles.filterChipText, { color: primaryColor }]}>
                  {label}: {displayVal}{onClearFilter ? ' ✕' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
          {activeFilterEntries.length > 1 && onClearAllFilters && (
            <TouchableOpacity onPress={onClearAllFilters} style={styles.clearAllBtn}>
              <Text style={styles.clearAllText}>Clear all</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}
      <FlatList
        data={items}
        keyExtractor={keyExtractor ?? ((item: any, index: number) => String(item?.id ?? index))}
        renderItem={
          renderItem ??
          (({ item }: { item: any }) => (
            <ClaudeRecordCard
              item={item}
              onPress={onCardPress ? () => onCardPress(item) : undefined}
              onPrimaryAction={onPrimaryAction ? () => onPrimaryAction(item) : undefined}
            />
          ))
        }
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={tintColor} />
          ) : undefined
        }
        onEndReached={onLoadMore}
        onEndReachedThreshold={0.4}
        contentContainerStyle={contentContainerStyle}
        ListEmptyComponent={
          ListEmptyComponent !== undefined ? (
            ListEmptyComponent
          ) : items.length === 0 ? (
            <View style={{ padding: 24, alignItems: 'center' }}>
              <Text>{emptyLabel}</Text>
            </View>
          ) : null
        }
        ListHeaderComponent={ListHeaderComponent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  toolbarScroll: {
    flexGrow: 0,
    marginBottom: 8,
  },
  toolbarContent: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    gap: 8,
    alignItems: 'center',
  },
  actionChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  actionChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  clearAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
});
