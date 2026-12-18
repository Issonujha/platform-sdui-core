import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
// @ts-ignore - react-dom is a host runtime dependency
import { createPortal } from 'react-dom';
import type {
  ColumnDef,
  DataTableResponse,
  FilterDef,
  TableViewMode,
  KanbanStageDef,
  StageTransitionOption,
} from '@issonujha/sdui-core';
export interface RowActionHelpers {
  isExpanded: boolean;
  toggleExpand: () => void;
  openDetail?: () => void;
}

export interface TableActionItem {
  id?: string;
  label: string;
  variant?: 'contained' | 'outlined' | 'text' | string;
  color?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  sx?: any;
  style?: React.CSSProperties;
}

export interface DynamicTableProps<T = any> {
  data: DataTableResponse<T> | T[];
  columns?: ColumnDef<T>[];
  filters?: FilterDef[];
  /** Legacy alias for `filters`. */
  customFilters?: FilterDef[];
  loading?: boolean;
  error?: string | null;
  userRoles?: string[];
  viewMode?: TableViewMode;
  onViewModeChange?: (mode: TableViewMode) => void;
  availableViews?: TableViewMode[];
  kanbanStages?: KanbanStageDef[];
  stageKey?: string;
  canDragRecord?: boolean | ((row: T) => boolean);
  onTransitionStage?: (row: T, targetStageKey: string, option?: StageTransitionOption) => Promise<void> | void;
  onPageChange?: (newPage: number) => void;
  onRowsPerPageChange?: (newSize: number) => void;
  onSortChange?: (columnKey: string, direction: 'asc' | 'desc') => void;
  onFilterChange?: (activeFilters: Record<string, unknown>) => void;
  onSearchChange?: (searchTerm: string) => void;
  onSearch?: (searchTerm: string) => void;
  searchValue?: string;
  onRowClick?: (row: T) => void;
  onExportCsv?: () => void;
  onExport?: (format: 'csv' | 'excel' | 'json' | 'print') => void;
  exportFormats?: Array<'csv' | 'excel' | 'json' | 'print'>;
  onRefresh?: () => void;
  title?: string;
  subtitle?: string;
  pageSizeOptions?: number[];
  defaultRowsPerPage?: number;
  renderCustomCard?: (row: T, onTransition?: (targetStageKey: string) => void) => React.ReactNode;
  actions?: ((row: T, helpers: RowActionHelpers) => React.ReactNode) | ((row: T) => React.ReactNode) | React.ReactNode;
  rowActions?: ((row: T, helpers: RowActionHelpers) => React.ReactNode) | ((row: T) => React.ReactNode) | any[] | React.ReactNode;
  renderExpandedRow?: (row: T, helpers: RowActionHelpers) => React.ReactNode;
  activeFilters?: Record<string, unknown>;
  emptyMessage?: string;
  exportFilename?: string;
  exportEndpoint?: string;
  timeZone?: string;
  tableActions?: React.ReactNode | TableActionItem[];
  extraHeaderActions?: React.ReactNode;
  compact?: boolean;
  enableExport?: boolean;
  enableLiveReload?: boolean;
  defaultLiveReload?: number;
  showGlobalFilters?: boolean;
  /** Force client-side filtering/sorting/pagination even when server callbacks are present. */
  clientSide?: boolean;
  /** Optional identifier for persisting column widths, hidden columns, and page size in localStorage. */
  tableId?: string;
  /** Enable interactive drag-to-resize on table column headers (default: true). */
  enableColumnResize?: boolean;
  /** Enable full-page / fullscreen expand toggle in toolbar (default: true). */
  enableFullPage?: boolean;
  /** Auto-switch to cards view on narrow (<768px) viewports when uncontrolled (default: true). */
  autoMobileCards?: boolean;
}

const STAGE_PALETTES = [
  { color: '#6366F1', bg: '#EEF2FF', text: '#4338CA', border: '#C7D2FE' }, // Indigo
  { color: '#F59E0B', bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' }, // Amber
  { color: '#3B82F6', bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' }, // Blue
  { color: '#10B981', bg: '#D1FAE5', text: '#047857', border: '#A7F3D0' }, // Emerald
  { color: '#EF4444', bg: '#FEE2E2', text: '#B91C1C', border: '#FECACA' }, // Red
  { color: '#8B5CF6', bg: '#EDE9FE', text: '#6D28D9', border: '#DDD6FE' }, // Purple
  { color: '#EC4899', bg: '#FCE7F3', text: '#BE185D', border: '#FBCFE8' }, // Pink
  { color: '#14B8A6', bg: '#CCFBF1', text: '#0F766E', border: '#99F6E4' }, // Teal
];

function formatStageLabel(code: string): string {
  if (!code) return '';
  return code
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeStageDef(raw: any, index = 0): KanbanStageDef {
  const key = String(raw.key || raw.code || raw.id || '').toUpperCase();
  const label = raw.label || raw.name || formatStageLabel(key);
  const palette = STAGE_PALETTES[index % STAGE_PALETTES.length];
  return {
    key,
    label,
    color: raw.color || palette.color,
    textColor: raw.textColor || palette.text,
    borderColor: raw.borderColor || palette.border,
    statuses: Array.isArray(raw.statuses) && raw.statuses.length > 0 ? raw.statuses : [key],
  };
}

function getRowStage<T>(row: T, stageKey?: string): string {
  if (!row) return '';
  const r = row as Record<string, unknown>;
  const val = (stageKey && r[stageKey]) || r.deliveryStatus || r.stageCode || r.stageName || r.status || r.stage || '';
  return String(val).toUpperCase();
}

function getBadgeStyle(val: string): { bg: string; text: string; border: string } {
  const s = String(val || '').toUpperCase();
  if (['ACTIVE', 'APPROVED', 'SUCCESS', 'DELIVERED', 'PAID', 'COMPLETED', 'OPEN', 'TRUE'].includes(s)) {
    return { bg: '#ECFDF5', text: '#065F46', border: '#A7F3D0' };
  }
  if (['PENDING', 'PROCESSING', 'IN_TRANSIT', 'PLACED', 'ACCEPTED', 'PACKED', 'DISPATCHED', 'WARN', 'WARNING'].includes(s)) {
    return { bg: '#FFFBEB', text: '#92400E', border: '#FDE68A' };
  }
  if (['CANCELLED', 'REJECTED', 'FAILED', 'SUSPENDED', 'BLOCKED', 'BANNED', 'ERROR', 'FALSE'].includes(s)) {
    return { bg: '#FEF2F2', text: '#991B1B', border: '#FECACA' };
  }
  if (['SIMULATED', 'INFO', 'SELLER', 'WEB', 'EMAIL', 'SMS', 'IN_APP'].includes(s)) {
    return { bg: '#EFF6FF', text: '#1E40AF', border: '#BFDBFE' };
  }
  if (s.includes('OTP') || s.includes('SECURITY')) {
    return { bg: '#FAF5FF', text: '#6B21A8', border: '#E9D5FF' };
  }
  return { bg: '#F1F5F9', text: '#334155', border: '#E2E8F0' };
}

function extractEntityDisplay(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && !Array.isArray(val)) {
    return val.label || val.name || val.displayName || val.title || val.username || val.email || val.code || val.id || '';
  }
  return String(val);
}

export function DynamicTable<T = any>({
  data: rawData,
  columns: customColumns,
  filters: customFiltersProp,
  customFilters: customFiltersAlias,
  loading = false,
  error = null,
  userRoles = [],
  viewMode: controlledViewMode,
  onViewModeChange,
  availableViews: propAvailableViews,
  kanbanStages: explicitKanbanStages,
  stageKey,
  canDragRecord = true,
  onTransitionStage,
  onPageChange,
  onRowsPerPageChange,
  onSortChange,
  onFilterChange,
  onSearchChange,
  onSearch,
  searchValue: controlledSearchValue,
  onRowClick,
  onExportCsv,
  onExport,
  exportFormats = ['csv', 'excel', 'json', 'print'],
  onRefresh,
  title,
  subtitle,
  pageSizeOptions = [10, 15, 25, 50, 100],
  defaultRowsPerPage = 10,
  renderCustomCard,
  actions,
  rowActions,
  renderExpandedRow,
  activeFilters,
  emptyMessage,
  exportFilename,
  exportEndpoint,
  tableActions,
  extraHeaderActions,
  compact = false,
  enableExport,
  enableLiveReload,
  defaultLiveReload,
  showGlobalFilters,
  timeZone,
  clientSide,
  tableId,
  enableColumnResize = true,
  enableFullPage = true,
  autoMobileCards = true,
}: DynamicTableProps<T>) {
  const customFilters = customFiltersProp && customFiltersProp.length > 0 ? customFiltersProp : customFiltersAlias;
  // Normalize incoming data (can be DataTableResponse or Array)
  const isResponseObject = Boolean(rawData && typeof rawData === 'object' && !Array.isArray(rawData));
  const normalizedData: DataTableResponse<T> = useMemo(() => {
    if (isResponseObject) {
      const resp = rawData as DataTableResponse<T>;
      const resolvedContent = Array.isArray(resp.content) ? resp.content : [];
      const resolvedTotalElements =
        typeof resp.totalElements === 'number' ? resp.totalElements : resolvedContent.length;
      const resolvedPageSize =
        typeof resp.pageSize === 'number' && resp.pageSize > 0
          ? resp.pageSize
          : typeof (resp as any).size === 'number' && (resp as any).size > 0
          ? (resp as any).size
          : defaultRowsPerPage;
      const resolvedPageNumber =
        typeof resp.pageNumber === 'number'
          ? resp.pageNumber
          : typeof (resp as any).page === 'number'
          ? (resp as any).page
          : typeof (resp as any).number === 'number'
          ? (resp as any).number
          : 0;
      const computedTotalPages = Math.max(1, Math.ceil(resolvedTotalElements / Math.max(1, resolvedPageSize)));
      const resolvedTotalPages =
        typeof resp.totalPages === 'number' && resp.totalPages > 0
          ? (resolvedTotalElements > resolvedPageSize ? Math.max(resp.totalPages, computedTotalPages) : resp.totalPages)
          : computedTotalPages;
      const resolvedLast =
        typeof resp.last === 'boolean'
          ? resp.last
          : typeof (resp as any).isLast === 'boolean'
          ? (resp as any).isLast
          : resolvedPageNumber >= resolvedTotalPages - 1;
      return {
        content: resolvedContent,
        totalElements: resolvedTotalElements,
        totalPages: resolvedTotalPages,
        pageNumber: resolvedPageNumber,
        pageSize: resolvedPageSize,
        last: resolvedLast,
        columns: Array.isArray(resp.columns) ? resp.columns : [],
        filters: Array.isArray(resp.filters) ? resp.filters : [],
        sortBy: resp.sortBy,
        sortDir: resp.sortDir,
        stages: resp.stages,
        enableExport: typeof enableExport === 'boolean' ? enableExport : resp.enableExport,
        enableLiveReload: typeof enableLiveReload === 'boolean' ? enableLiveReload : resp.enableLiveReload,
        enableColumnVisibility: resp.enableColumnVisibility,
      };
    }
    const arr = Array.isArray(rawData) ? rawData : [];
    return {
      content: arr,
      totalElements: arr.length,
      totalPages: 1,
      pageNumber: 0,
      pageSize: arr.length || defaultRowsPerPage,
      last: true,
      columns: [],
      filters: [],
      enableExport: typeof enableExport === 'boolean' ? enableExport : true,
      enableLiveReload: typeof enableLiveReload === 'boolean' ? enableLiveReload : true,
    };
  }, [rawData, isResponseObject, defaultRowsPerPage, enableExport, enableLiveReload]);

  // Measure root container width so expanded rows stay sticky and viewport-constrained on wide tables
  const rootRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || !renderExpandedRow || typeof window === 'undefined') return undefined;

    const updateWidth = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      setContainerWidth((prev) => (prev !== next ? next : prev));
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [renderExpandedRow]);

  // Dynamic View Mode + responsive mobile-web auto-cards
  const userToggledViewRef = useRef(false);
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsNarrowViewport(e.matches);
    setIsNarrowViewport(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const [internalViewMode, setInternalViewMode] = useState<TableViewMode>('table');
  const activeView: TableViewMode = controlledViewMode ?? internalViewMode;

  const setViewMode = (mode: TableViewMode) => {
    userToggledViewRef.current = true;
    setInternalViewMode(mode);
    onViewModeChange?.(mode);
  };

  // Search state
  const [internalSearch, setInternalSearch] = useState('');
  const activeSearch = controlledSearchValue !== undefined ? controlledSearchValue : internalSearch;

  const handleSearchInput = (val: string) => {
    setInternalSearch(val);
    onSearchChange?.(val);
    onSearch?.(val);
  };

  // Filter drawer / panel state
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [filterDrawerSearch, setFilterDrawerSearch] = useState('');
  const [internalFilters, setInternalFilters] = useState<Record<string, unknown>>({});
  const effectiveFilters = useMemo(() => {
    return activeFilters !== undefined ? activeFilters : internalFilters;
  }, [activeFilters, internalFilters]);

  // Client-side pagination fallback state (used when rawData is an array or no onPageChange is provided)
  const storageKey = tableId ? `sdui_dt_${tableId}` : null;
  const readPersistedLayout = useCallback(() => {
    if (!storageKey || typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [storageKey]);

  const [internalPage, setInternalPage] = useState(0);
  const [internalPageSize, setInternalPageSize] = useState<number>(() => {
    const persisted = readPersistedLayout();
    return typeof persisted?.pageSize === 'number' ? persisted.pageSize : defaultRowsPerPage;
  });

  // Full-Page / Fullscreen state
  const [isFullPage, setIsFullPage] = useState(false);
  useEffect(() => {
    if (!isFullPage || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullPage(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullPage]);

  // Column widths & drag-to-resize state
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const persisted = readPersistedLayout();
    return persisted?.columnWidths && typeof persisted.columnWidths === 'object' ? persisted.columnWidths : {};
  });

  const startColumnResize = useCallback(
    (colKey: string, e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const th = (e.currentTarget as HTMLElement).closest('th');
      const startWidth = columnWidths[colKey] || (th ? th.getBoundingClientRect().width : 140);
      const startX = e.clientX;

      const onMouseMove = (moveEvent: MouseEvent) => {
        const delta = moveEvent.clientX - startX;
        const nextWidth = Math.max(72, Math.min(640, Math.round(startWidth + delta)));
        setColumnWidths((prev) => ({ ...prev, [colKey]: nextWidth }));
      };

      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      };

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    },
    [columnWidths]
  );

  const resetColumnWidth = useCallback((colKey: string) => {
    setColumnWidths((prev) => {
      const next = { ...prev };
      delete next[colKey];
      return next;
    });
  }, []);

  // Column header filter popover state + viewport anchor rect (portaled to body to prevent overflowX/transform offset)
  const [activeHeaderFilterCol, setActiveHeaderFilterCol] = useState<string | null>(null);
  const [headerFilterAnchor, setHeaderFilterAnchor] = useState<{ top: number; left: number; right: number; alignRight: boolean } | null>(null);
  const headerFilterPopoverRef = useRef<HTMLDivElement>(null);
  const headerFilterTriggerRef = useRef<HTMLElement | null>(null);
  const headerFilterAlignRef = useRef<'left' | 'center' | 'right' | undefined>(undefined);

  const computeHeaderFilterAnchor = useCallback((el: HTMLElement, colAlign?: 'left' | 'center' | 'right') => {
    const rect = el.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    return {
      top: rect.bottom + 6,
      left: Math.min(Math.max(8, rect.left), Math.max(8, vw - 248)),
      right: Math.max(8, vw - rect.right),
      alignRight: colAlign === 'right' || rect.left > vw - 260,
    };
  }, []);

  useEffect(() => {
    if (!activeHeaderFilterCol) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (headerFilterPopoverRef.current?.contains(target)) return;
      if (headerFilterTriggerRef.current?.contains(target)) return;
      setActiveHeaderFilterCol(null);
    };

    const handleReposition = () => {
      const trigger = headerFilterTriggerRef.current;
      if (!trigger || !trigger.isConnected) {
        setActiveHeaderFilterCol(null);
        return;
      }
      const rect = trigger.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
        setActiveHeaderFilterCol(null);
        return;
      }
      setHeaderFilterAnchor(computeHeaderFilterAnchor(trigger, headerFilterAlignRef.current));
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveHeaderFilterCol(null);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeHeaderFilterCol, computeHeaderFilterAnchor]);

  // Sorting state (client-side + parent notification)
  const [internalSortBy, setInternalSortBy] = useState<string | undefined>(normalizedData.sortBy);
  const [internalSortDir, setInternalSortDir] = useState<'asc' | 'desc'>((normalizedData.sortDir as 'asc' | 'desc') || 'asc');

  // Export Dropdown & Notification State
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    if (exportMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [exportMenuOpen]);

  const activeSortBy = internalSortBy !== undefined ? internalSortBy : normalizedData.sortBy;
  const activeSortDir = internalSortDir || (normalizedData.sortDir as 'asc' | 'desc') || 'asc';

  const handleSort = (columnKey: string) => {
    let nextDir: 'asc' | 'desc' = 'asc';
    if (activeSortBy === columnKey) {
      nextDir = activeSortDir === 'asc' ? 'desc' : 'asc';
    }
    setInternalSortBy(columnKey);
    setInternalSortDir(nextDir);
    onSortChange?.(columnKey, nextDir);
  };

  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(() => {
    const persisted = readPersistedLayout();
    return Array.isArray(persisted?.hiddenColumns) ? new Set<string>(persisted.hiddenColumns) : new Set<string>();
  });

  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          columnWidths,
          hiddenColumns: Array.from(hiddenColumns),
          pageSize: internalPageSize,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, columnWidths, hiddenColumns, internalPageSize]);

  const [expandedRows, setExpandedRows] = useState<Set<any>>(() => new Set());

  const toggleRowExpansion = useCallback((rowId: any) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }, []);

  const renderActionContent = useCallback((row: T, rowId: any) => {
    const isExpanded = expandedRows.has(rowId);
    const toggleExpand = () => toggleRowExpansion(rowId);
    const helpers: RowActionHelpers = { isExpanded, toggleExpand };

    const actionFn = actions || rowActions;
    if (typeof actionFn === 'function') {
      try {
        return (actionFn as any)(row, helpers);
      } catch (err) {
        console.error('[DynamicTable] Error executing actions renderer:', err);
        return null;
      }
    }
    if (Array.isArray(rowActions)) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {(rowActions as any[]).map((ra, idx) => {
            if (ra.isVisible && !ra.isVisible(row)) return null;
            return (
              <button
                key={ra.id || ra.label || idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  ra.onClick?.(row);
                }}
                disabled={ra.disabled}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 8px',
                  borderRadius: 6,
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#334155',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: ra.disabled ? 'not-allowed' : 'pointer',
                  ...ra.style,
                }}
              >
                {ra.icon && <span>{ra.icon}</span>}
                <span>{ra.label}</span>
              </button>
            );
          })}
        </div>
      );
    }
    return (actions as React.ReactNode) || null;
  }, [actions, rowActions, expandedRows, toggleRowExpansion]);

  // Dynamic cell value resolver using column key, nested dot-paths (e.g. 'shop.name'), or custom accessor
  const getCellValue = useCallback((row: any, col: ColumnDef<T>): any => {
    if (!row || !col) return '';
    if (typeof (col as any).accessor === 'function') {
      try {
        return (col as any).accessor(row);
      } catch {
        // fallback
      }
    }
    const key = col.key;
    if (!key) return '';
    if (row[key] !== undefined && row[key] !== null) {
      return row[key];
    }
    if (key.includes('.')) {
      return key.split('.').reduce((acc, part) => (acc ? acc[part] : undefined), row);
    }
    return row[key];
  }, []);

  // Columns resolution
  const columns: ColumnDef<T>[] = useMemo(() => {
    let base = customColumns && customColumns.length > 0
      ? customColumns
      : normalizedData.columns && normalizedData.columns.length > 0
      ? normalizedData.columns
      : [];

    if (base.length === 0 && normalizedData.content.length > 0) {
      const sample = normalizedData.content[0] as Record<string, unknown>;
      base = Object.keys(sample).slice(0, 8).map((k) => ({
        key: k,
        label: formatStageLabel(k),
        type: typeof sample[k] === 'number' ? 'number' : 'text',
        sortable: true,
      }));
    }

    return base.filter(
      (c) => !c.rolesAllowed || c.rolesAllowed.length === 0 || c.rolesAllowed.some((r) => userRoles.includes(r))
    );
  }, [customColumns, normalizedData.columns, normalizedData.content, userRoles]);

  const visibleColumns = useMemo(() => {
    return columns.filter((c) => !hiddenColumns.has(c.key));
  }, [columns, hiddenColumns]);

  // Filters resolution
  const filters: FilterDef[] = useMemo(() => {
    const base = customFilters && customFilters.length > 0 ? customFilters : normalizedData.filters || [];
    return base.filter(
      (f) => !f.rolesAllowed || f.rolesAllowed.length === 0 || f.rolesAllowed.some((r) => userRoles.includes(r))
    );
  }, [customFilters, normalizedData.filters, userRoles]);

  // Auto-generate filters for visible filterable columns that don't have an explicit FilterDef
  // Intelligently supports foreign keys, nested entities, and discrete options
  const effectiveFilterDefs: FilterDef[] = useMemo(() => {
    const result = [...filters];
    const registeredKeys = new Set(result.map((f) => f.key || f.columnKey));

    columns.forEach((col) => {
      if (col.filterable === false) return;
      if (registeredKeys.has(col.key)) return;

      const distinct = new Set<string>();

      (normalizedData.content || []).forEach((row: any) => {
        const rawVal = getCellValue(row, col);
        if (rawVal === undefined || rawVal === null || rawVal === '') return;
        if (Array.isArray(rawVal)) {
          rawVal.forEach((item) => {
            const s = typeof item === 'object' ? extractEntityDisplay(item) : String(item);
            if (s && s !== '[object Object]') distinct.add(s);
          });
        } else if (typeof rawVal === 'object') {
          const s = extractEntityDisplay(rawVal);
          if (s && s !== '[object Object]') distinct.add(s);
        } else {
          distinct.add(String(rawVal));
        }
      });

      const uniqueCount = distinct.size;
      const colType = String(col.type || '').toLowerCase();
      const colKeyLower = String(col.key || '').toLowerCase();
      const isDateCol = colType === 'date' || colType === 'datetime' || colType === 'timestamp';
      const isBooleanCol = colType === 'boolean';
      const isFreeTextKey = /^(email|phone|phonenumber|mobile|ip|ipaddress|address|description|url|slug|id)$/i.test(colKeyLower);
      const isSelect =
        colType === 'badge' ||
        (colType !== 'text' && !isBooleanCol && !isFreeTextKey && uniqueCount > 0 && uniqueCount <= 20);

      if (isDateCol) {
        result.push({
          key: col.key,
          label: col.label || (col as any).header || col.key,
          type: 'DATE_RANGE',
          columnKey: col.key,
        });
      } else if (isBooleanCol) {
        result.push({
          key: col.key,
          label: col.label || (col as any).header || col.key,
          type: 'BOOLEAN',
          columnKey: col.key,
        });
      } else if (isSelect) {
        result.push({
          key: col.key,
          label: col.label || (col as any).header || col.key,
          type: 'SELECT',
          columnKey: col.key,
          options: Array.from(distinct)
            .sort()
            .map((v) => ({ label: v, value: v })),
        });
      } else {
        result.push({
          key: col.key,
          label: col.label || (col as any).header || col.key,
          type: 'SEARCH',
          columnKey: col.key,
          placeholder: `Filter ${col.label || (col as any).header || col.key}…`,
        });
      }
    });

    return result;
  }, [filters, visibleColumns, normalizedData.content, getCellValue]);

  const isFilterValueActive = useCallback((v: unknown): boolean => {
    if (v === undefined || v === null || v === '' || v === 'ALL' || v === 'all') return false;
    if (Array.isArray(v) && v.length === 0) return false;
    if (typeof v === 'object' && !Array.isArray(v)) {
      const obj = v as Record<string, unknown>;
      if ('from' in obj || 'to' in obj) {
        return Boolean(obj.from || obj.to);
      }
    }
    return true;
  }, []);

  // Active filter entries (ignores empty strings, 'ALL', empty arrays, and empty date ranges)
  const activeFilterEntries = useMemo(() => {
    return Object.entries(effectiveFilters).filter(([_, v]) => isFilterValueActive(v));
  }, [effectiveFilters, isFilterValueActive]);

  // Active filter count
  const activeFiltersCount = activeFilterEntries.length;

  const updateFilterValue = useCallback(
    (filterKey: string, nextVal: unknown) => {
      const next = { ...effectiveFilters };
      if (!isFilterValueActive(nextVal)) {
        delete next[filterKey];
      } else {
        next[filterKey] = nextVal;
      }
      setInternalFilters(next);
      setInternalPage(0);
      onFilterChange?.(next);
    },
    [effectiveFilters, isFilterValueActive, onFilterChange]
  );

  const renderFilterControl = useCallback(
    (boundFilter: FilterDef, opts?: { autoFocus?: boolean; placeholder?: string; allLabel?: string }) => {
      const val = effectiveFilters[boundFilter.key];
      const fType = boundFilter.type || 'SEARCH';
      const inputStyle: React.CSSProperties = {
        width: '100%',
        padding: '6px 8px',
        borderRadius: 6,
        border: '1px solid var(--border-strong, #CBD5E1)',
        fontSize: '0.78rem',
        color: 'var(--text-main, #0F172A)',
        backgroundColor: 'var(--surface-card, #FFFFFF)',
        outline: 'none',
        boxSizing: 'border-box',
      };

      if (fType === 'MULTI_SELECT' || (fType === 'FACET' && boundFilter.multiple)) {
        const selected = Array.isArray(val) ? val.map(String) : val ? [String(val)] : [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 160, overflowY: 'auto' }}>
            {(boundFilter.options || []).map((opt) => {
              const optVal = String(opt.value);
              const checked = selected.includes(optVal);
              return (
                <label
                  key={optVal}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    fontSize: '0.76rem',
                    cursor: 'pointer',
                    padding: '3px 4px',
                    borderRadius: 4,
                    backgroundColor: checked ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const nextList = checked ? selected.filter((s) => s !== optVal) : [...selected, optVal];
                        updateFilterValue(boundFilter.key, nextList);
                      }}
                    />
                    <span>{opt.label}</span>
                  </span>
                  {opt.count != null && (
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted, #64748B)' }}>{opt.count}</span>
                  )}
                </label>
              );
            })}
          </div>
        );
      }

      if (fType === 'SELECT' || fType === 'FACET') {
        return (
          <select
            autoFocus={opts?.autoFocus}
            value={String(val || '')}
            onChange={(e) => updateFilterValue(boundFilter.key, e.target.value)}
            style={inputStyle}
          >
            <option value="">{opts?.allLabel || `All ${boundFilter.label}`}</option>
            {(boundFilter.options || []).map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}{opt.count != null ? ` (${opt.count})` : ''}
              </option>
            ))}
          </select>
        );
      }

      if (fType === 'BOOLEAN') {
        return (
          <select
            autoFocus={opts?.autoFocus}
            value={val === true || val === 'true' ? 'true' : val === false || val === 'false' ? 'false' : ''}
            onChange={(e) => updateFilterValue(boundFilter.key, e.target.value)}
            style={inputStyle}
          >
            <option value="">All</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        );
      }

      if (fType === 'DATE_RANGE') {
        const range = (val && typeof val === 'object' && !Array.isArray(val) ? val : {}) as { from?: string; to?: string };
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="date"
                aria-label={`${boundFilter.label} from`}
                value={range.from || ''}
                onChange={(e) => updateFilterValue(boundFilter.key, { ...range, from: e.target.value || undefined })}
                style={{ ...inputStyle, flex: 1, fontSize: '0.72rem' }}
              />
              <input
                type="date"
                aria-label={`${boundFilter.label} to`}
                value={range.to || ''}
                onChange={(e) => updateFilterValue(boundFilter.key, { ...range, to: e.target.value || undefined })}
                style={{ ...inputStyle, flex: 1, fontSize: '0.72rem' }}
              />
            </div>
          </div>
        );
      }

      return (
        <input
          autoFocus={opts?.autoFocus}
          type="text"
          placeholder={opts?.placeholder || boundFilter.placeholder || `Filter by ${boundFilter.label}…`}
          value={String(val || '')}
          onChange={(e) => updateFilterValue(boundFilter.key, e.target.value)}
          style={inputStyle}
        />
      );
    },
    [effectiveFilters, updateFilterValue]
  );

  const isServerPaginated = isResponseObject && Boolean(onPageChange);
  const shouldClientSearch = clientSide === true || !isResponseObject || (!onSearchChange && !onSearch);
  const shouldClientFilter = clientSide === true || !isResponseObject || !onFilterChange;
  const shouldClientSort = clientSide === true || !isResponseObject || !onSortChange;
  const shouldClientPaginate = clientSide === true || !isResponseObject || !onPageChange;

  // Processed Content with mode-aware Search, Multi-Column Filtering, and Sorting
  const processedContent = useMemo(() => {
    let list = Array.isArray(normalizedData.content) ? [...normalizedData.content] : [];

    // 1. Search Filter (only client-side when not server-handled)
    if (shouldClientSearch && activeSearch && activeSearch.trim()) {
      const q = activeSearch.trim().toLowerCase();
      list = list.filter((row: any) => {
        if (!row || typeof row !== 'object') return false;
        return Object.entries(row).some(([_, val]) => {
          if (val === null || val === undefined) return false;
          if (typeof val === 'object') {
            const entityStr = extractEntityDisplay(val);
            if (entityStr && entityStr.toLowerCase().includes(q)) return true;
            try {
              return JSON.stringify(val).toLowerCase().includes(q);
            } catch {
              return false;
            }
          }
          return String(val).toLowerCase().includes(q);
        });
      });
    }

    // 2. Filter Drawer & Multi-Column Filters (only client-side when not server-handled)
    if (shouldClientFilter && activeFilterEntries.length > 0) {
      list = list.filter((row: any) => {
        return activeFilterEntries.every(([filterKey, filterVal]) => {
          const fltDef = effectiveFilterDefs.find((f) => f.key === filterKey || f.columnKey === filterKey);
          const colDef = columns.find((c) => c.key === filterKey || (fltDef && fltDef.columnKey === c.key));

          let rowVal = colDef ? getCellValue(row, colDef) : (row[filterKey] ?? row[filterKey.toLowerCase()]);
          if (rowVal === undefined || rowVal === null) {
            rowVal = row[filterKey] ?? row[filterKey.toLowerCase()];
          }
          if (rowVal === undefined || rowVal === null) return false;

          const filterType = fltDef?.type || (typeof filterVal === 'string' && filterVal.length > 0 ? 'SEARCH' : 'SELECT');

          // DATE_RANGE object filter ({ from?: string; to?: string })
          if (filterType === 'DATE_RANGE' && typeof filterVal === 'object' && !Array.isArray(filterVal)) {
            const { from, to } = filterVal as { from?: string; to?: string };
            const rowTime = new Date(rowVal as string | number).getTime();
            if (isNaN(rowTime)) return false;
            if (from) {
              const fromTime = new Date(from).setHours(0, 0, 0, 0);
              if (rowTime < fromTime) return false;
            }
            if (to) {
              const toTime = new Date(to).setHours(23, 59, 59, 999);
              if (rowTime > toTime) return false;
            }
            return true;
          }

          // BOOLEAN filter
          if (filterType === 'BOOLEAN') {
            return String(Boolean(rowVal)).toLowerCase() === String(filterVal).toLowerCase();
          }

          const strFilter = String(filterVal).trim().toLowerCase();

          // Array row value (e.g. roles, surfaces)
          if (Array.isArray(rowVal)) {
            if (Array.isArray(filterVal)) {
              return filterVal.some((fv) => rowVal.some((rv) => {
                const s = typeof rv === 'object' ? extractEntityDisplay(rv) : String(rv);
                return s.toLowerCase() === String(fv).toLowerCase();
              }));
            }
            return rowVal.some((rv) => {
              const strRow = (typeof rv === 'object' ? extractEntityDisplay(rv) : String(rv)).toLowerCase();
              return filterType === 'SEARCH' ? strRow.includes(strFilter) : strRow === strFilter;
            });
          }

          // Array filter value
          if (Array.isArray(filterVal)) {
            const s = (typeof rowVal === 'object' ? extractEntityDisplay(rowVal) : String(rowVal)).toLowerCase();
            return filterVal.some((fv) => s === String(fv).toLowerCase());
          }

          let strRow = '';
          if (typeof rowVal === 'object') {
            strRow = (extractEntityDisplay(rowVal) + ' ' + (rowVal.id || '') + ' ' + (rowVal.email || '') + ' ' + (rowVal.code || '')).toLowerCase();
          } else {
            strRow = String(rowVal).trim().toLowerCase();
          }

          if (filterType === 'SELECT') {
            const displayStr = (typeof rowVal === 'object' ? extractEntityDisplay(rowVal) : String(rowVal)).toLowerCase();
            return displayStr === strFilter || strRow.split(',').map((s) => s.trim().toLowerCase()).includes(strFilter);
          }

          return strRow.includes(strFilter);
        });
      });
    }

    // 3. Sorting (only client-side when not server-handled)
    if (shouldClientSort && activeSortBy) {
      const col = columns.find((c) => c.key === activeSortBy);
      list.sort((a: any, b: any) => {
        let valA = typeof (col as any)?.accessor === 'function' ? (col as any).accessor(a) : a[activeSortBy];
        let valB = typeof (col as any)?.accessor === 'function' ? (col as any).accessor(b) : b[activeSortBy];

        if (valA === valB) return 0;
        if (valA === null || valA === undefined) return 1;
        if (valB === null || valB === undefined) return -1;

        if (typeof valA === 'number' && typeof valB === 'number') {
          return activeSortDir === 'desc' ? valB - valA : valA - valB;
        }

        if (col?.type === 'date' || (typeof valA === 'string' && valA.match(/^\d{4}-\d{2}-\d{2}/))) {
          const timeA = new Date(valA).getTime();
          const timeB = new Date(valB).getTime();
          if (!isNaN(timeA) && !isNaN(timeB)) {
            return activeSortDir === 'desc' ? timeB - timeA : timeA - timeB;
          }
        }

        const strA = String(valA).toLowerCase();
        const strB = String(valB).toLowerCase();
        const comp = strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
        return activeSortDir === 'desc' ? -comp : comp;
      });
    }

    return list;
  }, [normalizedData.content, activeSearch, effectiveFilters, activeFilterEntries, activeSortBy, activeSortDir, columns, shouldClientSearch, shouldClientFilter, shouldClientSort, effectiveFilterDefs, getCellValue]);

  const effectivePageSize = onRowsPerPageChange ? normalizedData.pageSize : internalPageSize;
  const effectiveTotalElements = isServerPaginated ? normalizedData.totalElements : processedContent.length;
  const effectiveTotalPages = isServerPaginated
    ? Math.max(1, normalizedData.totalPages)
    : Math.max(1, Math.ceil(effectiveTotalElements / Math.max(1, effectivePageSize)));
  const effectivePageNumber = isServerPaginated
    ? normalizedData.pageNumber
    : Math.min(internalPage, effectiveTotalPages - 1);
  const effectiveLast = isServerPaginated
    ? normalizedData.last
    : effectivePageNumber >= effectiveTotalPages - 1;

  const paginatedContent = useMemo(() => {
    if (!shouldClientPaginate) return processedContent;
    const start = effectivePageNumber * effectivePageSize;
    return processedContent.slice(start, start + effectivePageSize);
  }, [shouldClientPaginate, processedContent, effectivePageNumber, effectivePageSize]);

  // Dynamic Kanban Stages
  const kanbanStages: KanbanStageDef[] = useMemo(() => {
    if (explicitKanbanStages && explicitKanbanStages.length > 0) {
      return explicitKanbanStages.map((s, i) => normalizeStageDef(s, i));
    }
    if (Array.isArray(normalizedData.stages) && normalizedData.stages.length > 0) {
      return normalizedData.stages.map((s, i) => normalizeStageDef(s, i));
    }
    // Derive dynamically from content
    const stageMap = new Map<string, { label: string }>();
    const ordered: string[] = [];
    normalizedData.content.forEach((item) => {
      const key = getRowStage(item, stageKey);
      if (key && !stageMap.has(key)) {
        const label = (item as any).stageName || formatStageLabel(key);
        stageMap.set(key, { label });
        ordered.push(key);
      }
    });
    if (ordered.length === 0) {
      return [normalizeStageDef({ key: 'DEFAULT', label: 'All Records' }, 0)];
    }
    return ordered.map((k, idx) => {
      const info = stageMap.get(k)!;
      return normalizeStageDef({ key: k, label: info.label }, idx);
    });
  }, [explicitKanbanStages, normalizedData.stages, normalizedData.content, stageKey]);

  // Available Views
  const availableViews: TableViewMode[] = useMemo(() => {
    if (propAvailableViews && propAvailableViews.length > 0) {
      return propAvailableViews;
    }
    return ['table', 'kanban', 'cards'];
  }, [propAvailableViews]);

  useEffect(() => {
    if (
      autoMobileCards &&
      controlledViewMode === undefined &&
      !userToggledViewRef.current &&
      isNarrowViewport &&
      availableViews.includes('cards')
    ) {
      setInternalViewMode('cards');
    }
  }, [autoMobileCards, controlledViewMode, isNarrowViewport, availableViews]);

  // Drag and drop state for Kanban
  const [draggedItem, setDraggedItem] = useState<T | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  const isDraggable = (row: T) => {
    if (typeof canDragRecord === 'function') return canDragRecord(row);
    return Boolean(canDragRecord);
  };

  const handleDragStart = (e: React.DragEvent, item: T) => {
    setDraggedItem(item);
    e.dataTransfer.setData('text/plain', String((item as any).id ?? ''));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCol !== colKey) setDragOverCol(colKey);
  };

  const handleDrop = async (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    setDragOverCol(null);
    if (!draggedItem) return;
    const currentStage = getRowStage(draggedItem, stageKey);
    if (currentStage !== colKey && onTransitionStage) {
      await onTransitionStage(draggedItem, colKey);
    }
    setDraggedItem(null);
  };

  // Helper to extract clean display/export string from row & column dynamically
  const getExportCellValue = useCallback((row: any, col: ColumnDef<T>): string => {
    const v = getCellValue(row, col);
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') {
      if (Array.isArray(v)) {
        return v.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join('; ');
      }
      return JSON.stringify(v);
    }
    return String(v);
  }, [getCellValue]);

  const triggerDownload = useCallback((blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }, []);

  // Multi-Format Export across CSV, Excel (.xls), JSON, and Print/PDF
  const handleExport = useCallback((format: 'csv' | 'excel' | 'json' | 'print' = 'csv') => {
    if (onExport) {
      onExport(format);
      return;
    }
    if (format === 'csv' && onExportCsv) {
      onExportCsv();
      return;
    }

    if (exportEndpoint) {
      const q = activeSearch ? `&search=${encodeURIComponent(activeSearch)}` : '';
      const url = `${exportEndpoint}${exportEndpoint.includes('?') ? '&' : '?'}format=${format}${q}`;
      window.open(url, '_blank');
      setExportNotice(`Exporting ${format.toUpperCase()} from server…`);
      setTimeout(() => setExportNotice(null), 3000);
      return;
    }

    const rowsData = Array.isArray(processedContent) ? processedContent : [];
    const count = rowsData.length;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileNameBase = `${exportFilename || (title ? title.toLowerCase().replace(/[^a-z0-9]+/g, '_') : 'export')}_${dateStamp}`;

    if (count === 0) {
      setExportNotice('Exported column headers template (0 records found)');
      setTimeout(() => setExportNotice(null), 4000);
    } else {
      setExportNotice(`Exported ${count} record${count === 1 ? '' : 's'} as ${format.toUpperCase()}`);
      setTimeout(() => setExportNotice(null), 3000);
    }

    // 1. CSV Format
    if (format === 'csv') {
      const headers = visibleColumns.map((c) => c.label || (c as any).header || c.key);
      const rows = rowsData.map((row) =>
        visibleColumns.map((c) => {
          const val = getExportCellValue(row, c);
          if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
            return `"${val.replace(/"/g, '""')}"`;
          }
          return val;
        })
      );
      const csvString = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
      const blob = new Blob([`\uFEFF${csvString}`], { type: 'text/csv;charset=utf-8;' });
      triggerDownload(blob, `${fileNameBase}.csv`);
      return;
    }

    // 2. Excel Format (.xls)
    if (format === 'excel') {
      const escapeXml = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
      const headersHtml = visibleColumns.map((c) => `<th style="background:#F1F5F9;color:#0F172A;font-weight:bold;border:1px solid #CBD5E1;padding:8px 12px;text-align:left;">${escapeXml(c.label || (c as any).header || c.key)}</th>`).join('');
      const rowsHtml = rowsData.map((row) =>
        `<tr>${visibleColumns.map((c) => `<td style="border:1px solid #E2E8F0;padding:6px 12px;">${escapeXml(getExportCellValue(row, c))}</td>`).join('')}</tr>`
      ).join('');
      const excelHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
          <head>
            <!--[if gte mso 9]>
            <xml>
              <x:ExcelWorkbook>
                <x:ExcelWorksheets>
                  <x:ExcelWorksheet>
                    <x:Name>${escapeXml(title || 'Records')}</x:Name>
                    <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
                  </x:ExcelWorksheet>
                </x:ExcelWorksheets>
              </x:ExcelWorkbook>
            </xml>
            <![endif]-->
            <meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8"/>
          </head>
          <body>
            <table>
              <thead><tr>${headersHtml}</tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </body>
        </html>
      `.trim();
      const blob = new Blob([excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
      triggerDownload(blob, `${fileNameBase}.xls`);
      return;
    }

    // 3. JSON Format (.json)
    if (format === 'json') {
      const exportJson = rowsData.map((row) => {
        const item: Record<string, unknown> = {};
        visibleColumns.forEach((c) => {
          const key = c.label || c.key;
          item[key] = getExportCellValue(row, c);
        });
        return item;
      });
      const jsonString = JSON.stringify(exportJson, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
      triggerDownload(blob, `${fileNameBase}.json`);
      return;
    }

    // 4. Print / PDF
    if (format === 'print') {
      const escapeXml = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
      const printWindow = window.open('', '_blank', 'width=1000,height=800');
      if (printWindow) {
        const printHeaders = visibleColumns.map((c) => `<th style="border: 1px solid #CBD5E1; padding: 8px 12px; text-align: left; background: #F8FAFC; font-weight: 700; font-size: 11px;">${escapeXml(c.label || (c as any).header || c.key)}</th>`).join('');
        const printRows = rowsData.map((row) =>
          `<tr>${visibleColumns.map((c) => `<td style="border: 1px solid #E2E8F0; padding: 8px 12px; font-size: 11px;">${escapeXml(getExportCellValue(row, c))}</td>`).join('')}</tr>`
        ).join('');
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>${escapeXml(title || 'Records Export')}</title>
              <style>
                body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #0F172A; }
                h1 { font-size: 20px; margin: 0 0 6px 0; font-weight: 800; }
                .meta { font-size: 12px; color: #64748B; margin-bottom: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 12px; }
                @media print {
                  @page { margin: 10mm; }
                  body { padding: 0; }
                }
              </style>
            </head>
            <body>
              <h1>${escapeXml(title || 'Records Export')}</h1>
              <div class="meta">Exported on ${new Date().toLocaleString('en-IN', timeZone ? { timeZone } : undefined)} · ${count} records</div>
              <table>
                <thead><tr>${printHeaders}</tr></thead>
                <tbody>${printRows}</tbody>
              </table>
            </body>
          </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
        }, 300);
      } else {
        window.print();
      }
      return;
    }
  }, [onExport, onExportCsv, processedContent, exportFilename, title, visibleColumns, getExportCellValue, triggerDownload]);

  // Filter drawer toggle column
  const toggleColumnVisibility = (key: string) => {
    setHiddenColumns((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Render cell content dynamically based on column.type from backend schema
  const renderCellContent = (row: T, column: ColumnDef<T>): React.ReactNode => {
    if (typeof (column as any).render === 'function') {
      const cellVal = typeof (column as any).accessor === 'function'
        ? (column as any).accessor(row)
        : (row as Record<string, unknown>)[column.key];
      return (column as any).render(cellVal, row);
    }

    const val = getCellValue(row, column);
    const type = String(column.type || 'text').toLowerCase();

    if (val === null || val === undefined || val === '') {
      return <span style={{ color: '#94A3B8' }}>—</span>;
    }

    // 1. Code / Identifier with optional stacked timestamp
    if (type === 'code') {
      const dateVal = (row as any).createdAtFormatted || (row as any).createdAt;
      return (
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#0F172A', letterSpacing: '-0.01em' }}>{String(val)}</div>
          {dateVal && (
            <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: 2 }}>{String(dateVal)}</div>
          )}
        </div>
      );
    }

    // 2. Avatar with initial circle
    if (type === 'avatar') {
      const initial = (row as any).customerInitial || (String(val)[0] ? String(val)[0].toUpperCase() : 'C');
      return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: '50%',
              backgroundColor: '#F1EFEA',
              color: '#574F47',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.72rem',
              fontWeight: 800,
              border: '1px solid #DCD4C8',
              flexShrink: 0,
            }}
          >
            {initial}
          </div>
          <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0F172A' }}>{String(val)}</span>
        </div>
      );
    }

    // 3. Stage Pill with progression dots
    if (type === 'stage') {
      const badgeStyle = getBadgeStyle(String(val));
      const stepIdx = Number((row as any).stepIndex || 1);
      const totalSteps = Number((row as any).totalSteps || 6);

      return (
        <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '3px 10px',
              borderRadius: 9999,
              fontSize: '0.74rem',
              fontWeight: 800,
              backgroundColor: badgeStyle.bg,
              color: badgeStyle.text,
              border: `1px solid ${badgeStyle.border}`,
              width: 'fit-content',
            }}
          >
            {String(val).replace(/_/g, ' ')}
          </span>
          {totalSteps > 1 && (
            <div style={{ display: 'flex', gap: 4, alignItems: 'center', paddingLeft: 2 }}>
              {Array.from({ length: totalSteps }).map((_, idx) => (
                <div
                  key={idx}
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: '50%',
                    backgroundColor: idx + 1 <= stepIdx ? badgeStyle.text : '#E2DACF',
                  }}
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    // 4. SLA Indicator
    if (type === 'sla') {
      const isLate = Boolean((row as any).slaBreached || String(val).toLowerCase().includes('late'));
      return (
        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: isLate ? '#DC2626' : '#475569' }}>
          {String(val)}
        </span>
      );
    }

    // 5. Badge (Generic & Status)
    if (type === 'badge') {
      const s = String(val || '').toUpperCase();
      const isPaid = s === 'PAID' || s === 'SUCCESS' || s === 'ACTIVE';
      const isPending = s === 'PENDING';
      const isRefund = s === 'REFUND' || s === 'FAILED' || s === 'CANCELLED';
      const bg = isPaid ? '#D1FAE5' : isPending ? '#FEF3C7' : isRefund ? '#FEE2E2' : '#F1F5F9';
      const text = isPaid ? '#047857' : isPending ? '#B45309' : isRefund ? '#B91C1C' : '#475569';
      return (
        <span
          style={{
            display: 'inline-block',
            padding: '2px 8px',
            borderRadius: 9999,
            fontSize: '0.7rem',
            fontWeight: 800,
            backgroundColor: bg,
            color: text,
            textTransform: 'uppercase',
          }}
        >
          {String(val).replace(/_/g, ' ')}
        </span>
      );
    }

    // 6. Money / Currency
    if (type === 'money' || type === 'currency') {
      const num = Number(val);
      const symbol = column.currency === 'USD' ? '$' : '₹';
      return (
        <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace', fontWeight: 800, fontSize: '0.88rem', color: '#0F172A' }}>
          {symbol}{isNaN(num) ? String(val) : Math.round(num).toLocaleString('en-IN')}
        </span>
      );
    }

    // 7. Date / Datetime
    if (type === 'date' || type === 'datetime') {
      const d = new Date(val as string);
      if (!isNaN(d.getTime())) {
        const opts: Intl.DateTimeFormatOptions = type === 'datetime'
          ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) }
          : { day: '2-digit', month: 'short', year: 'numeric', ...(timeZone ? { timeZone } : {}) };
        return (
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted, #475569)', whiteSpace: 'nowrap' }}>
            {d.toLocaleDateString('en-IN', opts)}
          </span>
        );
      }
    }

    // 8. Image
    if (type === 'image') {
      const src = String(val);
      if (src.startsWith('http') || src.startsWith('/')) {
        return (
          <img
            src={src}
            alt="thumbnail"
            style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover', border: '1px solid #E2E8F0' }}
          />
        );
      }
    }

    // 9. Number
    if (type === 'number') {
      const num = Number(val);
      return (
        <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.82rem', fontWeight: 600, color: '#0F172A' }}>
          {isNaN(num) ? String(val) : num.toLocaleString()}
        </span>
      );
    }

    // 10. Pre-rendered React element (e.g. type === 'custom')
    if (React.isValidElement(val)) {
      return val;
    }

    // 11. Foreign Entity Object
    if (typeof val === 'object') {
      const display = extractEntityDisplay(val);
      const sub = (val as any).email || (val as any).phoneNumber || (val as any).sublabel || (val as any).address;
      return (
        <div>
          <span style={{ fontSize: '0.82rem', color: '#1E293B', fontWeight: 600 }}>
            {display || '—'}
          </span>
          {sub && sub !== display && (
            <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{sub}</div>
          )}
        </div>
      );
    }

    // 12. Default Text
    return (
      <span style={{ fontSize: '0.82rem', color: '#1E293B', fontWeight: 500 }}>
        {String(val)}
      </span>
    );
  };

  return (
    <div
      ref={rootRef}
      className={`sdui-dynamic-table-root${isFullPage ? ' sdui-dt-fullpage' : ''}`}
      style={
        isFullPage
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 1300,
              background: 'var(--bg-app, #F8FAFC)',
              padding: 20,
              overflowY: 'auto',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            }
          : {
              width: '100%',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            }
      }
    >
      {/* ── 1. Top Header Toolbar ── */}
      <div
        className="sdui-dt-header"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 12,
          padding: '14px 18px',
          background: 'var(--surface-card, #FFFFFF)',
          borderRadius: 16,
          border: '1px solid var(--border-subtle, #E2E8F0)',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04), 0 6px 20px rgba(15, 23, 42, 0.02)',
        }}
      >
        {(title || subtitle || extraHeaderActions || tableActions) && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ minWidth: 200, flex: '1 1 240px' }}>
              {title && (
                <h2 style={{ margin: 0, fontSize: '1.14rem', fontWeight: 800, color: 'var(--text-main, #0F172A)', letterSpacing: '-0.02em' }}>
                  {title}
                </h2>
              )}
              {(subtitle || effectiveTotalElements > 0 || exportNotice) && (
                <div style={{ marginTop: 3, fontSize: '0.78rem', color: 'var(--text-muted, #64748B)', fontWeight: 500 }}>
                  {subtitle}
                  {effectiveTotalElements > 0 && (
                    <span>{subtitle ? ' · ' : ''}<strong style={{ color: 'var(--color-primary, #6366F1)' }}>{effectiveTotalElements.toLocaleString()}</strong> records</span>
                  )}
                  {exportNotice && (
                    <span
                      style={{
                        marginLeft: 8,
                        padding: '2px 8px',
                        borderRadius: 6,
                        backgroundColor: '#EFF6FF',
                        color: '#1D4ED8',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        border: '1px solid #BFDBFE',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>✓</span>
                      <span>{exportNotice}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {(extraHeaderActions || tableActions) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {extraHeaderActions}
                {tableActions && (
                  Array.isArray(tableActions) ? (
                    tableActions.map((act: any, idx: number) => {
                      if (React.isValidElement(act)) {
                        return React.cloneElement(act, { key: (act as any).key || idx });
                      }
                      if (act && typeof act === 'object') {
                        const isContained = act.variant === 'contained' || !act.variant;
                        return (
                          <button
                            key={act.id || act.label || idx}
                            type="button"
                            onClick={act.onClick}
                            disabled={act.disabled}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '7px 14px',
                              borderRadius: 10,
                              border: isContained ? 'none' : '1px solid var(--border-strong, #CBD5E1)',
                              backgroundColor: isContained ? 'var(--color-primary, #6366F1)' : 'var(--surface-card, #FFFFFF)',
                              color: isContained ? '#FFFFFF' : 'var(--text-main, #334155)',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              cursor: act.disabled ? 'not-allowed' : 'pointer',
                              opacity: act.disabled ? 0.6 : 1,
                              transition: 'all 0.15s ease',
                              whiteSpace: 'nowrap',
                              ...act.style,
                            }}
                          >
                            {act.icon && <span style={{ display: 'inline-flex', alignItems: 'center' }}>{act.icon}</span>}
                            <span>{act.label}</span>
                          </button>
                        );
                      }
                      return null;
                    })
                  ) : (
                    tableActions
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* Toolbar Controls Row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingTop: (title || subtitle || extraHeaderActions || tableActions) ? 10 : 0, borderTop: (title || subtitle || extraHeaderActions || tableActions) ? '1px solid var(--border-subtle, #F1F5F9)' : 'none' }}>
          {/* Search Box */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--surface-card, #FFFFFF)',
              border: '1px solid var(--border-strong, #CBD5E1)',
              borderRadius: 10,
              padding: '6px 12px',
              gap: 8,
              minWidth: 220,
              flex: '1 1 240px',
              maxWidth: 340,
            }}
          >
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted, #94A3B8)' }}>🔍</span>
            <input
              type="text"
              className="sdui-dt-input"
              placeholder="Search records…"
              value={activeSearch}
              onChange={(e) => handleSearchInput(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                outline: 'none',
                padding: 0,
                margin: 0,
                boxShadow: 'none',
                fontSize: '0.82rem',
                color: 'var(--text-main, #0F172A)',
                width: '100%',
              }}
            />
            {activeSearch && (
              <button
                type="button"
                onClick={() => handleSearchInput('')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: 'var(--text-muted, #94A3B8)',
                  fontSize: '0.82rem',
                  padding: 0,
                }}
              >
                ✕
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>

          {/* Segmented View Switcher */}
          {availableViews.length > 1 && (
            <div
              style={{
                display: 'inline-flex',
                background: 'var(--surface-subtle, #F8FAFC)',
                border: '1px solid var(--border-subtle, #E2E8F0)',
                borderRadius: 10,
                padding: 3,
                gap: 2,
              }}
            >
              {availableViews.includes('table') && (
                <button
                  type="button"
                  title="Table View"
                  onClick={() => setViewMode('table')}
                  style={{
                    padding: '5px 11px',
                    borderRadius: 7,
                    border: 'none',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: activeView === 'table' ? 'var(--surface-card, #FFFFFF)' : 'transparent',
                    color: activeView === 'table' ? 'var(--color-primary, #6366F1)' : '#64748B',
                    boxShadow: activeView === 'table' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>☰</span>
                  <span>Table</span>
                </button>
              )}
              {availableViews.includes('kanban') && (
                <button
                  type="button"
                  title="Kanban Board"
                  onClick={() => setViewMode('kanban')}
                  style={{
                    padding: '5px 11px',
                    borderRadius: 7,
                    border: 'none',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: activeView === 'kanban' ? 'var(--surface-card, #FFFFFF)' : 'transparent',
                    color: activeView === 'kanban' ? 'var(--color-primary, #6366F1)' : '#64748B',
                    boxShadow: activeView === 'kanban' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>⊞</span>
                  <span>Kanban</span>
                </button>
              )}
              {availableViews.includes('cards') && (
                <button
                  type="button"
                  title="Cards Grid"
                  onClick={() => setViewMode('cards')}
                  style={{
                    padding: '5px 11px',
                    borderRadius: 7,
                    border: 'none',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: activeView === 'cards' ? 'var(--surface-card, #FFFFFF)' : 'transparent',
                    color: activeView === 'cards' ? 'var(--color-primary, #6366F1)' : '#64748B',
                    boxShadow: activeView === 'cards' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>▦</span>
                  <span>Cards</span>
                </button>
              )}
            </div>
          )}

          {/* Refresh Action */}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh Records"
              style={{
                padding: '6px 12px',
                borderRadius: 10,
                border: '1px solid var(--border-subtle, #E2E8F0)',
                background: 'var(--surface-card, #FFFFFF)',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#475569',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <span>↻</span>
              <span>Refresh</span>
            </button>
          )}

          {/* Multi-Format Export Action (CSV, Excel, JSON, Print/PDF) */}
          {normalizedData.enableExport !== false && (
            <div style={{ position: 'relative' }} ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                title="Export Records (CSV, Excel, JSON, Print/PDF)"
                aria-expanded={exportMenuOpen}
                aria-haspopup="true"
                style={{
                  padding: '6px 12px',
                  borderRadius: 10,
                  border: `1px solid ${exportMenuOpen ? 'var(--color-primary, #6366F1)' : 'var(--border-subtle, #E2E8F0)'}`,
                  background: exportMenuOpen ? 'rgba(99, 102, 241, 0.08)' : 'var(--surface-card, #FFFFFF)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: exportMenuOpen ? 'var(--color-primary, #6366F1)' : '#475569',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  transition: 'all 0.15s ease',
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ display: 'block', flexShrink: 0 }}
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Export</span>
                <span
                  style={{
                    fontSize: '0.62rem',
                    transition: 'transform 0.15s ease',
                    transform: exportMenuOpen ? 'rotate(180deg)' : 'none',
                    display: 'inline-block',
                  }}
                >
                  ▼
                </span>
              </button>

              {exportMenuOpen && (
                <div
                  className="sdui-dt-export-menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    right: 0,
                    width: 210,
                    background: '#FFFFFF',
                    borderRadius: 12,
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.08)',
                    zIndex: 1050,
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  {exportFormats.includes('csv') && (
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        handleExport('csv');
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        transition: 'background-color 0.15s',
                      }}
                      onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = '#F8FAFC')}
                      onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                    >
                      <span style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(79, 70, 229, 0.08)', color: '#4F46E5', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                          <line x1="16" y1="13" x2="8" y2="13" />
                          <line x1="16" y1="17" x2="8" y2="17" />
                        </svg>
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#0F172A' }}>Export as CSV</div>
                        <div style={{ fontSize: '0.68rem', color: '#64748B' }}>Comma-separated (.csv)</div>
                      </div>
                    </button>
                  )}

                  {exportFormats.includes('excel') && (
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        handleExport('excel');
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        transition: 'background-color 0.15s',
                      }}
                      onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = '#F8FAFC')}
                      onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                    >
                      <span style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(5, 150, 105, 0.1)', color: '#059669', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                          <line x1="3" y1="9" x2="21" y2="9" />
                          <line x1="3" y1="15" x2="21" y2="15" />
                          <line x1="9" y1="3" x2="9" y2="21" />
                        </svg>
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#0F172A' }}>Export as Excel</div>
                        <div style={{ fontSize: '0.68rem', color: '#64748B' }}>Microsoft Excel (.xls)</div>
                      </div>
                    </button>
                  )}

                  {exportFormats.includes('json') && (
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        handleExport('json');
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        transition: 'background-color 0.15s',
                      }}
                      onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = '#F8FAFC')}
                      onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                    >
                      <span style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(217, 119, 6, 0.1)', color: '#D97706', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1" />
                          <path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1" />
                        </svg>
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#0F172A' }}>Export as JSON</div>
                        <div style={{ fontSize: '0.68rem', color: '#64748B' }}>Raw data (.json)</div>
                      </div>
                    </button>
                  )}

                  {exportFormats.includes('print') && (
                    <>
                      <div style={{ height: 1, backgroundColor: '#E2E8F0', margin: '3px 0' }} />
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          handleExport('print');
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          textAlign: 'left',
                          width: '100%',
                          transition: 'background-color 0.15s',
                        }}
                        onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = '#F8FAFC')}
                        onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                      >
                        <span style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(71, 85, 105, 0.1)', color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="6 9 6 2 18 2 18 9" />
                            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                            <rect x="6" y="14" width="12" height="8" />
                          </svg>
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#0F172A' }}>Print / PDF</div>
                          <div style={{ fontSize: '0.68rem', color: '#64748B' }}>Formatted print view</div>
                        </div>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Sort Picker for Cards / Kanban views */}
          {activeView !== 'table' && columns.some((c) => c.sortable !== false) && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <select
                aria-label="Sort records by"
                value={activeSortBy || ''}
                onChange={(e) => {
                  const nextKey = e.target.value;
                  if (!nextKey) return;
                  setInternalSortBy(nextKey);
                  onSortChange?.(nextKey, activeSortDir);
                }}
                style={{
                  padding: '6px 10px',
                  borderRadius: 10,
                  border: '1px solid var(--border-subtle, #E2E8F0)',
                  background: 'var(--surface-card, #FFFFFF)',
                  color: 'var(--text-main, #0F172A)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <option value="">Sort by…</option>
                {columns
                  .filter((c) => c.sortable !== false)
                  .map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label || (c as any).header || c.key}
                    </option>
                  ))}
              </select>
              {activeSortBy && (
                <button
                  type="button"
                  title="Toggle sort direction"
                  onClick={() => handleSort(activeSortBy)}
                  style={{
                    padding: '6px 9px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle, #E2E8F0)',
                    background: 'var(--surface-card, #FFFFFF)',
                    color: 'var(--color-primary, #6366F1)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {activeSortDir === 'desc' ? '▼' : '▲'}
                </button>
              )}
            </div>
          )}

          {/* Filters & Columns Drawer Button */}
          <button
            type="button"
            onClick={() => setFilterDrawerOpen(true)}
            style={{
              padding: '6px 14px',
              borderRadius: 10,
              border: `1px solid ${activeFiltersCount > 0 ? 'var(--color-primary, #6366F1)' : 'var(--border-subtle, #E2E8F0)'}`,
              background: activeFiltersCount > 0 ? 'rgba(99, 102, 241, 0.08)' : 'var(--surface-card, #FFFFFF)',
              color: activeFiltersCount > 0 ? 'var(--color-primary, #6366F1)' : '#0F172A',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>⚙</span>
            <span>Filters & Columns</span>
            {activeFiltersCount > 0 && (
              <span
                style={{
                  background: 'var(--color-primary, #6366F1)',
                  color: '#FFFFFF',
                  borderRadius: 9999,
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  padding: '1px 6px',
                }}
              >
                {activeFiltersCount}
              </span>
            )}
          </button>

          {enableFullPage && (
            <button
              type="button"
              onClick={() => setIsFullPage((prev) => !prev)}
              title={isFullPage ? 'Exit Full Page (Esc)' : 'Expand to Full Page'}
              aria-label={isFullPage ? 'Exit Full Page' : 'Full Page'}
              style={{
                padding: '6px 12px',
                borderRadius: 10,
                border: `1px solid ${isFullPage ? 'var(--color-primary, #6366F1)' : 'var(--border-subtle, #E2E8F0)'}`,
                background: isFullPage ? 'rgba(99, 102, 241, 0.08)' : 'var(--surface-card, #FFFFFF)',
                color: isFullPage ? 'var(--color-primary, #6366F1)' : 'var(--text-main, #0F172A)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <span>{isFullPage ? '✕' : '⛶'}</span>
              <span>{isFullPage ? 'Exit Full Page' : 'Full Page'}</span>
            </button>
          )}
          </div>
        </div>
      </div>

      {/* ── Slide-Out Filters & Columns Drawer (Portaled above navbar & floating widgets) ── */}
      {filterDrawerOpen && (() => {
        const colKeys = new Set(columns.map((c) => c.key));
        const standaloneFilters = effectiveFilterDefs.filter(
          (f) => !colKeys.has(f.columnKey || f.key) &&
            (!filterDrawerSearch || (f.label || f.key).toLowerCase().includes(filterDrawerSearch.toLowerCase()))
        );
        const drawerNode = (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.35)',
              backdropFilter: 'blur(3px)',
              zIndex: 100000,
              display: 'flex',
              justifyContent: 'flex-end',
            }}
            onClick={() => setFilterDrawerOpen(false)}
          >
            <div
              style={{
                width: 400,
                maxWidth: '92vw',
                height: '100%',
                backgroundColor: 'var(--surface-card, #FFFFFF)',
                color: 'var(--text-main, #0F172A)',
                boxShadow: '-8px 0 32px rgba(15, 23, 42, 0.18)',
                display: 'flex',
                flexDirection: 'column',
                boxSizing: 'border-box',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <div
                style={{
                  padding: '16px 20px',
                  borderBottom: '1px solid var(--border-subtle, #E2E8F0)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-main, #0F172A)' }}>Filters & Columns</h3>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted, #64748B)', marginTop: 2 }}>
                    {visibleColumns.length} of {columns.length} columns visible{activeFiltersCount > 0 ? ` · ${activeFiltersCount} active` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close Filters & Columns"
                  onClick={() => setFilterDrawerOpen(false)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    fontSize: '1.2rem',
                    color: 'var(--text-muted, #64748B)',
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Drawer Search */}
              <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-subtle, #E2E8F0)' }}>
                <input
                  type="text"
                  placeholder="Find a column or filter…"
                  value={filterDrawerSearch}
                  onChange={(e) => setFilterDrawerSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border-strong, #CBD5E1)',
                    backgroundColor: 'var(--surface-card, #FFFFFF)',
                    color: 'var(--text-main, #0F172A)',
                    fontSize: '0.8rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Unified Columns & Dynamic Filters List */}
              <div style={{ padding: '16px 20px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                {standaloneFilters.length > 0 && (
                  <>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted, #94A3B8)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                      Global Filters
                    </div>
                    {standaloneFilters.map((flt) => (
                      <div
                        key={flt.key}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: '1px solid var(--border-subtle, #E2E8F0)',
                          backgroundColor: 'var(--surface-card, #FFFFFF)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main, #0F172A)' }}>
                            {flt.label || flt.key}
                          </span>
                          <span style={{ fontSize: '0.66rem', fontWeight: 600, color: 'var(--text-muted, #94A3B8)', textTransform: 'uppercase' }}>
                            {flt.type}
                          </span>
                        </div>
                        {renderFilterControl(flt)}
                      </div>
                    ))}
                  </>
                )}

                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted, #94A3B8)', letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: standaloneFilters.length > 0 ? 6 : 0 }}>
                  Columns & Active Dimensions
                </div>

                {columns
                  .filter((c) => !filterDrawerSearch || (c.label || (c as any).header || c.key).toLowerCase().includes(filterDrawerSearch.toLowerCase()))
                  .map((col) => {
                    const isVisible = !hiddenColumns.has(col.key);
                    const boundFilter = effectiveFilterDefs.find((f) => f.key === col.key || f.columnKey === col.key);

                    return (
                      <div
                        key={col.key}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: '1px solid var(--border-subtle, #E2E8F0)',
                          backgroundColor: isVisible ? 'var(--surface-card, #FFFFFF)' : 'var(--surface-subtle, #F8FAFC)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, color: isVisible ? 'var(--text-main, #0F172A)' : 'var(--text-muted, #94A3B8)' }}>
                            <input
                              type="checkbox"
                              checked={isVisible}
                              onChange={() => toggleColumnVisibility(col.key)}
                              style={{ cursor: 'pointer' }}
                            />
                            <span>{col.label || (col as any).header || col.key}</span>
                          </label>
                          <span style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted, #94A3B8)', textTransform: 'uppercase' }}>
                            {col.type || 'text'}
                          </span>
                        </div>

                        {boundFilter && isVisible && (
                          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border-subtle, #E2E8F0)' }}>
                            {renderFilterControl(boundFilter)}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>

            {/* Drawer Footer */}
            <div
              style={{
                padding: '14px 20px',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#F8FAFC',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button
                  type="button"
                  onClick={() => {
                    setInternalFilters({});
                    setHiddenColumns(new Set());
                    onFilterChange?.({});
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#EF4444',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Clear all filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setColumnWidths({});
                    setHiddenColumns(new Set());
                    if (storageKey && typeof window !== 'undefined') {
                      try {
                        window.localStorage.removeItem(storageKey);
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-muted, #64748B)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Reset layout
                </button>
              </div>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                style={{
                  padding: '7px 18px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'var(--color-primary, #6366F1)',
                  color: '#FFFFFF',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
        );
        return typeof document !== 'undefined' ? createPortal(drawerNode, document.body) : drawerNode;
      })()}

      {/* ── 2. Error Display ── */}
      {error && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: '0.84rem',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {/* ── 2.5 Active Filters Strip ── */}
      {activeFilterEntries.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            backgroundColor: 'var(--surface-subtle, #F8FAFC)',
            borderRadius: 12,
            border: '1px solid var(--border-subtle, #E2E8F0)',
            flexWrap: 'wrap',
            fontSize: '0.76rem',
          }}
        >
          <span style={{ fontWeight: 800, color: '#64748B', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>⧩</span> Active Filters:
          </span>
          {activeFilterEntries.map(([key, val]) => {
            const colDef = columns.find((c) => c.key === key);
            const fltDef = effectiveFilterDefs.find((f) => f.key === key || f.columnKey === key);
            const label = fltDef?.label || colDef?.label || (colDef as any)?.header || key;
            let displayVal = String(val);
            if (Array.isArray(val)) {
              displayVal = val.join(', ');
            } else if (val && typeof val === 'object') {
              const obj = val as { from?: string; to?: string };
              if ('from' in obj || 'to' in obj) {
                displayVal = `${obj.from || '…'} → ${obj.to || '…'}`;
              }
            }

            return (
              <span
                key={key}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 8px',
                  borderRadius: 6,
                  backgroundColor: 'rgba(99, 102, 241, 0.08)',
                  border: '1px solid rgba(99, 102, 241, 0.25)',
                  color: 'var(--color-primary, #6366F1)',
                  fontWeight: 600,
                }}
              >
                <span>
                  {label}: <strong>{displayVal}</strong>
                </span>
                <button
                  type="button"
                  title={`Remove ${label} filter`}
                  onClick={() => {
                    const next = { ...effectiveFilters };
                    delete next[key];
                    setInternalFilters(next);
                    onFilterChange?.(next);
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    color: 'var(--color-primary, #6366F1)',
                    fontWeight: 800,
                    padding: 0,
                    fontSize: '0.8rem',
                    lineHeight: 1,
                  }}
                >
                  ✕
                </button>
              </span>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setInternalFilters({});
              onFilterChange?.({});
            }}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: '#EF4444',
              fontWeight: 700,
              fontSize: '0.74rem',
              marginLeft: 'auto',
            }}
          >
            Clear all filters
          </button>
        </div>
      )}

      {/* ── 3. TABLE VIEW ── */}
      {activeView === 'table' && (
        <div
          className="sdui-dt-surface"
          style={{
            width: '100%',
            overflowX: 'auto',
            background: 'var(--surface-card, #FFFFFF)',
            borderRadius: 16,
            border: '1px solid var(--border-subtle, #E2E8F0)',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04), 0 6px 20px rgba(15, 23, 42, 0.02)',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'left',
              fontSize: '0.82rem',
              tableLayout: Object.keys(columnWidths).length > 0 ? 'fixed' : 'auto',
            }}
          >
            <thead>
              <tr style={{ background: 'var(--surface-subtle, #F8FAFC)', borderBottom: '1px solid var(--border-subtle, #E2E8F0)' }}>
                {visibleColumns.map((col) => {
                  const isSorted = activeSortBy === col.key;
                  const sortDir = activeSortDir?.toLowerCase();
                  const boundFilter = effectiveFilterDefs.find((f) => f.key === col.key || f.columnKey === col.key);
                  const filterVal = boundFilter ? effectiveFilters[boundFilter.key] : undefined;
                  const isFilterActive = isFilterValueActive(filterVal);
                  const isPopoverOpen = activeHeaderFilterCol === col.key;

                  return (
                    <th
                      key={col.key}
                      style={{
                        position: 'relative',
                        width: columnWidths[col.key] || col.width || undefined,
                        minWidth: columnWidths[col.key] ? undefined : 90,
                        padding: compact ? '8px 12px' : '12px 16px',
                        fontWeight: 700,
                        color: isFilterActive ? 'var(--color-primary, #6366F1)' : 'var(--text-muted, #475569)',
                        fontSize: '0.74rem',
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        textAlign: col.align || 'left',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                        overflow: columnWidths[col.key] ? 'hidden' : undefined,
                        textOverflow: columnWidths[col.key] ? 'ellipsis' : undefined,
                      }}
                    >
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          justifyContent: col.align === 'right' ? 'flex-end' : col.align === 'center' ? 'center' : 'flex-start',
                          width: '100%',
                        }}
                      >
                        <span
                          onClick={() => col.sortable !== false && handleSort(col.key)}
                          style={{
                            cursor: col.sortable !== false ? 'pointer' : 'default',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                          title={col.sortable !== false ? `Click to sort by ${col.label || (col as any).header || col.key}` : undefined}
                        >
                          <span>{col.label || (col as any).header || col.key}</span>
                          {col.sortable !== false && (
                            <span style={{ fontSize: '0.7rem', color: isSorted ? 'var(--color-primary, #6366F1)' : '#CBD5E1' }}>
                              {isSorted ? (sortDir === 'desc' ? '▼' : '▲') : '⇅'}
                            </span>
                          )}
                        </span>

                        {/* Column Filter Icon Button */}
                        {col.filterable !== false && boundFilter && (
                          <button
                            type="button"
                            title={isFilterActive ? `Filtered by: ${filterVal} (Click to change)` : `Filter by ${col.label || col.key}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (activeHeaderFilterCol === col.key) {
                                setActiveHeaderFilterCol(null);
                                return;
                              }
                              const el = e.currentTarget as HTMLElement;
                              headerFilterTriggerRef.current = el;
                              headerFilterAlignRef.current = col.align;
                              setHeaderFilterAnchor(computeHeaderFilterAnchor(el, col.align));
                              setActiveHeaderFilterCol(col.key);
                            }}
                            style={{
                              border: isFilterActive ? '1px solid var(--color-primary, #6366F1)' : '1px solid #CBD5E1',
                              background: isFilterActive ? 'rgba(99, 102, 241, 0.12)' : '#FFFFFF',
                              color: isFilterActive ? 'var(--color-primary, #6366F1)' : '#64748B',
                              borderRadius: 6,
                              padding: '2px 5px',
                              cursor: 'pointer',
                              fontSize: '0.7rem',
                              lineHeight: 1,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <span>⧩</span>
                            {isFilterActive && (
                              <span
                                style={{
                                  width: 6,
                                  height: 6,
                                  borderRadius: '50%',
                                  backgroundColor: 'var(--color-primary, #6366F1)',
                                }}
                              />
                            )}
                          </button>
                        )}
                      </div>

                      {/* Column Header Floating Filter Dropdown (portaled to body so fixed positioning matches viewport rect) */}
                      {isPopoverOpen && boundFilter && (() => {
                        const popoverNode = (
                          <div
                            ref={headerFilterPopoverRef}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              position: 'fixed',
                              top: headerFilterAnchor ? Math.min(headerFilterAnchor.top, (typeof window !== 'undefined' ? window.innerHeight - 280 : 500)) : 80,
                              left: headerFilterAnchor && !headerFilterAnchor.alignRight ? Math.max(8, headerFilterAnchor.left) : 'auto',
                              right: headerFilterAnchor && headerFilterAnchor.alignRight ? Math.max(8, headerFilterAnchor.right) : 'auto',
                              minWidth: 230,
                              maxWidth: 300,
                              backgroundColor: 'var(--surface-card, #FFFFFF)',
                              color: 'var(--text-main, #0F172A)',
                              borderRadius: 12,
                              padding: '12px 14px',
                              boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.22), 0 8px 10px -6px rgba(15, 23, 42, 0.14)',
                              border: '1px solid var(--border-strong, #CBD5E1)',
                              zIndex: 100001,
                              textTransform: 'none',
                              fontWeight: 'normal',
                              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0F172A' }}>
                                Filter {col.label || (col as any).header || col.key}
                              </span>
                              {isFilterActive && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = { ...effectiveFilters };
                                    delete next[boundFilter.key];
                                    setInternalFilters(next);
                                    onFilterChange?.(next);
                                    setActiveHeaderFilterCol(null);
                                  }}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#EF4444',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    padding: 0,
                                  }}
                                >
                                  Clear
                                </button>
                              )}
                            </div>

                            {renderFilterControl(boundFilter, {
                              autoFocus: true,
                              placeholder: boundFilter.placeholder || `Filter by ${col.label || (col as any).header || col.key}…`,
                              allLabel: `All (${col.label || (col as any).header || col.key})`,
                            })}

                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10, gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => setActiveHeaderFilterCol(null)}
                                style={{
                                  padding: '4px 12px',
                                  borderRadius: 6,
                                  border: 'none',
                                  backgroundColor: 'var(--color-primary, #6366F1)',
                                  color: '#FFFFFF',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Done
                              </button>
                            </div>
                          </div>
                        );
                        return typeof document !== 'undefined' ? createPortal(popoverNode, document.body) : popoverNode;
                      })()}
                      {/* Column Resize Handle */}
                      {enableColumnResize && (
                        <span
                          role="separator"
                          aria-orientation="vertical"
                          title="Drag to resize column (double-click to reset)"
                          onMouseDown={(e) => startColumnResize(col.key, e)}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            resetColumnWidth(col.key);
                          }}
                          style={{
                            position: 'absolute',
                            top: 6,
                            right: 0,
                            bottom: 6,
                            width: 6,
                            cursor: 'col-resize',
                            borderRight: columnWidths[col.key] ? '2px solid var(--color-primary, #6366F1)' : '2px solid transparent',
                          }}
                        />
                      )}
                    </th>
                  );
                })}
                {Boolean(actions || rowActions) && (
                  <th
                    style={{
                      position: 'sticky',
                      right: 0,
                      zIndex: 2,
                      backgroundColor: 'var(--surface-subtle, #F8FAFC)',
                      boxShadow: '-6px 0 12px -4px rgba(15, 23, 42, 0.06)',
                      padding: compact ? '8px 12px' : '11px 14px',
                      fontWeight: 800,
                      color: 'var(--text-muted, #475569)',
                      fontSize: '0.72rem',
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      textAlign: 'right',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={visibleColumns.length + (actions || rowActions ? 1 : 0)} style={{ padding: 48, textAlign: 'center', color: '#64748B' }}>
                    <div style={{ fontSize: '1.2rem', marginBottom: 6 }}>⏳</div>
                    <div style={{ fontWeight: 600 }}>Loading records…</div>
                  </td>
                </tr>
              ) : paginatedContent.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + (actions || rowActions ? 1 : 0)} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted, #64748B)' }}>
                    <div style={{ fontSize: '1.4rem', marginBottom: 6 }}>📭</div>
                    <div style={{ fontWeight: 700, color: 'var(--text-main, #0F172A)', marginBottom: 2 }}>{emptyMessage || 'No records found'}</div>
                    <div style={{ fontSize: '0.76rem' }}>Try clearing filters or search terms</div>
                  </td>
                </tr>
              ) : (
                paginatedContent.map((row, idx) => {
                  const rowId = (row as any).id ?? (row as any)._id ?? idx;

                  return (
                    <React.Fragment key={rowId}>
                      <tr
                        onClick={(e) => {
                          const target = e.target as HTMLElement;
                          if (target.closest('button') || target.closest('a') || target.closest('select')) return;
                          onRowClick?.(row);
                        }}
                        style={{
                          borderBottom: '1px solid #F1F5F9',
                          cursor: onRowClick ? 'pointer' : 'default',
                          transition: 'background-color 0.15s ease',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(99, 102, 241, 0.04)')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                      >
                        {visibleColumns.map((col) => (
                          <td
                            key={col.key}
                            style={{
                              padding: compact ? '8px 12px' : '12px 16px',
                              textAlign: col.align || 'left',
                              verticalAlign: 'middle',
                            }}
                          >
                            {renderCellContent(row, col)}
                          </td>
                        ))}
                        {Boolean(actions || rowActions) && (
                          <td
                            style={{
                              position: 'sticky',
                              right: 0,
                              zIndex: 1,
                              backgroundColor: 'var(--surface-card, #FFFFFF)',
                              boxShadow: '-6px 0 12px -4px rgba(15, 23, 42, 0.06)',
                              padding: compact ? '8px 12px' : '11px 14px',
                              textAlign: 'right',
                              verticalAlign: 'middle',
                              whiteSpace: 'nowrap',
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {renderActionContent(row, rowId)}
                          </td>
                        )}
                      </tr>
                      {renderExpandedRow && expandedRows.has(rowId) && (
                        <tr>
                          <td
                            colSpan={visibleColumns.length + (actions || rowActions ? 1 : 0)}
                            style={{
                              padding: compact ? '8px 12px' : '12px 16px',
                              backgroundColor: 'rgba(99, 102, 241, 0.02)',
                              borderBottom: '1px solid #E2E8F0',
                            }}
                          >
                            <div
                              style={{
                                position: 'sticky',
                                left: 0,
                                width: containerWidth > 0 ? `${Math.max(containerWidth - 40, 280)}px` : '100%',
                                maxWidth: '100%',
                                boxSizing: 'border-box',
                              }}
                            >
                              {renderExpandedRow(row, {
                                isExpanded: true,
                                toggleExpand: () => toggleRowExpansion(rowId),
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── 4. KANBAN BOARD VIEW ── */}
      {activeView === 'kanban' && (
        <div
          className="sdui-kanban-board"
          style={{
            display: 'flex',
            gap: 16,
            overflowX: 'auto',
            paddingBottom: 14,
            minHeight: 520,
            alignItems: 'stretch',
          }}
        >
          {kanbanStages.map((stage) => {
            const isColOver = dragOverCol === stage.key;
            const stageRecords = processedContent.filter((item) => {
              if (stage.key === 'DEFAULT' && kanbanStages.length === 1) return true;
              const itemStage = getRowStage(item, stageKey);
              if (stage.statuses && stage.statuses.length > 0) {
                return stage.statuses.includes(itemStage) || itemStage === stage.key;
              }
              return itemStage === stage.key;
            });

            return (
              <div
                key={stage.key}
                onDragOver={(e) => handleDragOver(e, stage.key)}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => handleDrop(e, stage.key)}
                style={{
                  flex: '0 0 310px',
                  background: isColOver ? 'rgba(99, 102, 241, 0.08)' : 'var(--surface-subtle, #F8FAFC)',
                  border: `1px ${isColOver ? 'dashed var(--color-primary, #6366F1)' : 'solid var(--border-subtle, #E2E8F0)'}`,
                  borderRadius: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  maxHeight: 'calc(100vh - 280px)',
                  transition: 'all 0.15s ease',
                  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                }}
              >
                {/* Column Header */}
                <div
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: '1px solid var(--border-subtle, #E2E8F0)',
                    background: 'var(--surface-card, #FFFFFF)',
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                    borderTop: `3px solid ${stage.color || '#6366F1'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        backgroundColor: stage.color || '#6366F1',
                      }}
                    />
                    <span style={{ fontWeight: 800, fontSize: '0.82rem', color: '#0F172A' }}>{stage.label}</span>
                  </div>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 9999,
                      background: 'var(--surface-subtle, #F8FAFC)',
                      color: '#64748B',
                      border: '1px solid var(--border-subtle, #E2E8F0)',
                    }}
                  >
                    {stageRecords.length}
                  </span>
                </div>

                {/* Card List in Column */}
                <div
                  style={{
                    padding: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    overflowY: 'auto',
                    flex: 1,
                  }}
                >
                  {stageRecords.length === 0 ? (
                    <div style={{ padding: '36px 16px', textAlign: 'center', color: '#94A3B8', fontSize: '0.78rem', fontStyle: 'italic' }}>
                      No records in this stage
                    </div>
                  ) : (
                    stageRecords.map((item, i) => {
                      const draggable = isDraggable(item);
                      const isDragged = draggedItem && (draggedItem as any).id === (item as any).id;
                      const allowedNext: StageTransitionOption[] = (item as any).allowedNextTransitions || [];

                      if (renderCustomCard) {
                        return (
                          <div
                            key={(item as any).id ?? i}
                            draggable={draggable}
                            onDragStart={(e) => handleDragStart(e, item)}
                            onDragEnd={() => setDraggedItem(null)}
                            onClick={() => onRowClick?.(item)}
                          >
                            {renderCustomCard(item, (target) => onTransitionStage?.(item, target))}
                          </div>
                        );
                      }

                      return (
                        <div
                          key={(item as any).id ?? i}
                          draggable={draggable}
                          onDragStart={(e) => handleDragStart(e, item)}
                          onDragEnd={() => setDraggedItem(null)}
                          onClick={(e) => {
                            const target = e.target as HTMLElement;
                            if (target.closest('button') || target.closest('select')) return;
                            onRowClick?.(item);
                          }}
                          style={{
                            background: 'var(--surface-card, #FFFFFF)',
                            border: '1px solid var(--border-subtle, #E2E8F0)',
                            borderRadius: 12,
                            padding: '12px 14px',
                            cursor: draggable ? 'grab' : onRowClick ? 'pointer' : 'default',
                            opacity: isDragged ? 0.4 : 1,
                            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                            transition: 'all 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = 'translateY(-2px)';
                            e.currentTarget.style.boxShadow = '0 8px 20px rgba(15, 23, 42, 0.08)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = 'none';
                            e.currentTarget.style.boxShadow = '0 1px 3px rgba(15, 23, 42, 0.04)';
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6, marginBottom: 6 }}>
                            <span style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-main, #0F172A)', letterSpacing: '-0.01em' }}>
                              {(item as any).code || (item as any).name || (item as any).title || (item as any).shopName || (item as any).storeName || `#${String((item as any).id || i + 1).slice(0, 8)}`}
                            </span>
                            {((item as any).stageCode || (item as any).deliveryStatus || (item as any).status) && (
                              <span
                                style={{
                                  fontSize: '0.66rem',
                                  fontWeight: 700,
                                  padding: '2px 7px',
                                  borderRadius: 9999,
                                  backgroundColor: getBadgeStyle((item as any).stageCode || (item as any).deliveryStatus || (item as any).status).bg,
                                  color: getBadgeStyle((item as any).stageCode || (item as any).deliveryStatus || (item as any).status).text,
                                  border: `1px solid ${getBadgeStyle((item as any).stageCode || (item as any).deliveryStatus || (item as any).status).border}`,
                                }}
                              >
                                {String((item as any).stageName || (item as any).stageCode || (item as any).deliveryStatus || (item as any).status).replace(/_/g, ' ')}
                              </span>
                            )}
                          </div>

                          {(() => {
                            const detailCols = visibleColumns
                              .filter((c) => !['status', 'stagecode', 'stagename', 'deliverystatus', 'code', 'id'].includes(String(c.key).toLowerCase()))
                              .slice(0, 3);
                            if (detailCols.length > 0) {
                              return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 6 }}>
                                  {detailCols.map((col) => (
                                    <div key={col.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '0.73rem' }}>
                                      <span style={{ color: 'var(--text-muted, #64748B)', flexShrink: 0 }}>{col.label || (col as any).header || col.key}</span>
                                      <span style={{ fontWeight: 600, color: 'var(--text-main, #1E293B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {renderCellContent(item, col)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              );
                            }
                            return ((item as any).customerName || (item as any).storeName) ? (
                              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main, #1E293B)', marginBottom: 2 }}>
                                {(item as any).customerName || (item as any).storeName}
                              </div>
                            ) : null;
                          })()}

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                            {(item as any).totalAmount !== undefined && (
                              <span style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--color-primary, #6366F1)', fontFamily: 'ui-monospace, monospace' }}>
                                ₹{Number((item as any).totalAmount || 0).toLocaleString('en-IN')}
                              </span>
                            )}
                            {(item as any).createdAt && (
                              <span style={{ fontSize: '0.68rem', color: '#94A3B8' }}>
                                {new Date((item as any).createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', ...(timeZone ? { timeZone } : {}) })}
                              </span>
                            )}
                          </div>

                          {/* Quick Transition Action Buttons */}
                          {allowedNext.length > 0 && onTransitionStage && (
                            <div
                              style={{
                                marginTop: 8,
                                paddingTop: 8,
                                borderTop: '1px solid #F1F5F9',
                                display: 'flex',
                                gap: 4,
                                flexWrap: 'wrap',
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {allowedNext.map((opt) => (
                                <button
                                  key={opt.id || opt.code}
                                  type="button"
                                  onClick={() => onTransitionStage(item, opt.code || opt.id, opt)}
                                  style={{
                                    fontSize: '0.66rem',
                                    fontWeight: 700,
                                    padding: '2px 8px',
                                    borderRadius: 9999,
                                    border: '1px solid #BFDBFE',
                                    backgroundColor: '#EFF6FF',
                                    color: '#1D4ED8',
                                    cursor: 'pointer',
                                  }}
                                >
                                  → {opt.name || opt.code?.replace(/_/g, ' ')}
                                </button>
                              ))}
                            </div>
                          )}

                          {Boolean(actions || rowActions) && (
                            <div
                              style={{
                                marginTop: 6,
                                paddingTop: 6,
                                borderTop: '1px solid #F1F5F9',
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: 4,
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {renderActionContent(item, (item as any).id ?? i)}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── 5. CARDS GRID VIEW ── */}
      {activeView === 'cards' && (
        <div
          className="sdui-cards-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: 12,
          }}
        >
          {loading ? (
            <div style={{ gridColumn: '1 / -1', padding: 48, textAlign: 'center', color: '#64748B' }}>
              Loading cards…
            </div>
          ) : paginatedContent.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: 48, textAlign: 'center', color: 'var(--text-muted, #64748B)' }}>
              <div style={{ fontSize: '1.4rem', marginBottom: 6 }}>📭</div>
              <div style={{ fontWeight: 700, color: 'var(--text-main, #0F172A)', marginBottom: 2 }}>{emptyMessage || 'No records found'}</div>
              <div style={{ fontSize: '0.76rem' }}>Try clearing filters or search terms</div>
            </div>
          ) : (
            paginatedContent.map((item, idx) => {
              const currentStage = getRowStage(item, stageKey);
              const allowedNext: StageTransitionOption[] = (item as any).allowedNextTransitions || [];

              if (renderCustomCard) {
                return (
                  <div key={(item as any).id ?? idx} onClick={() => onRowClick?.(item)}>
                    {renderCustomCard(item, (target) => onTransitionStage?.(item, target))}
                  </div>
                );
              }

              return (
                <div
                  key={(item as any).id ?? idx}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('button')) return;
                    onRowClick?.(item);
                  }}
                  style={{
                    background: 'var(--surface-card, #FFFFFF)',
                    border: '1px solid var(--border-subtle, #E2E8F0)',
                    borderRadius: 14,
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    cursor: onRowClick ? 'pointer' : 'default',
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 8px 24px rgba(15, 23, 42, 0.08)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'none';
                    e.currentTarget.style.boxShadow = '0 1px 3px rgba(15, 23, 42, 0.04)';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-main, #0F172A)' }}>
                      {(item as any).code || (item as any).name || (item as any).title || (item as any).shopName || (item as any).storeName || (item as any).username || `#${String((item as any).id || idx + 1).slice(0, 8)}`}
                    </span>
                    {currentStage && (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 9999,
                          backgroundColor: getBadgeStyle(currentStage).bg,
                          color: getBadgeStyle(currentStage).text,
                          border: `1px solid ${getBadgeStyle(currentStage).border}`,
                        }}
                      >
                        {currentStage.replace(/_/g, ' ')}
                      </span>
                    )}
                  </div>

                  {(() => {
                    const detailCols = visibleColumns
                      .filter((c) => !['status', 'stagecode', 'stagename', 'deliverystatus', 'code', 'id'].includes(String(c.key).toLowerCase()))
                      .slice(0, 5);
                    if (detailCols.length > 0) {
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 6, borderTop: '1px solid var(--border-subtle, #F1F5F9)' }}>
                          {detailCols.map((col) => (
                            <div key={col.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: '0.76rem' }}>
                              <span style={{ color: 'var(--text-muted, #64748B)', flexShrink: 0 }}>{col.label || (col as any).header || col.key}</span>
                              <span style={{ fontWeight: 600, color: 'var(--text-main, #1E293B)', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {renderCellContent(item, col)}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    }
                    return (
                      <>
                        {((item as any).customerName || (item as any).storeName) && (
                          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#1E293B' }}>
                            {(item as any).customerName || (item as any).storeName}
                          </div>
                        )}
                        {(item as any).itemsSummary && (
                          <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                            {(item as any).itemsSummary}
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: 'auto',
                      paddingTop: 10,
                      borderTop: '1px solid #F1F5F9',
                    }}
                  >
                    {(item as any).totalAmount !== undefined && (
                      <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--color-primary, #6366F1)', fontFamily: 'ui-monospace, monospace' }}>
                        ₹{Number((item as any).totalAmount || 0).toLocaleString('en-IN')}
                      </span>
                    )}

                    {allowedNext.length > 0 && onTransitionStage && (
                      <button
                        type="button"
                        onClick={() => onTransitionStage(item, allowedNext[0].code || allowedNext[0].id, allowedNext[0])}
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '3px 10px',
                          borderRadius: 9999,
                          border: '1px solid #BFDBFE',
                          backgroundColor: '#EFF6FF',
                          color: '#1D4ED8',
                          cursor: 'pointer',
                        }}
                      >
                        → {allowedNext[0].name || allowedNext[0].code?.replace(/_/g, ' ')}
                      </button>
                    )}
                  </div>

                  {Boolean(actions || rowActions) && (
                    <div
                      style={{
                        marginTop: 6,
                        paddingTop: 8,
                        borderTop: '1px solid #F1F5F9',
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: 6,
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {renderActionContent(item, (item as any).id ?? (item as any)._id ?? idx)}
                    </div>
                  )}

                  {renderExpandedRow && expandedRows.has((item as any).id ?? (item as any)._id ?? idx) && (
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #E2E8F0' }}>
                      {renderExpandedRow(item, {
                        isExpanded: true,
                        toggleExpand: () => toggleRowExpansion((item as any).id ?? (item as any)._id ?? idx),
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ── 6. Bottom Pagination Footer ── */}
      <div
        className="sdui-dt-footer"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          padding: '10px 16px',
          background: 'var(--surface-card, #FFFFFF)',
          borderRadius: 14,
          border: '1px solid var(--border-subtle, #E2E8F0)',
          fontSize: '0.78rem',
          color: '#64748B',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span>Rows per page:</span>
          <select
            value={effectivePageSize}
            onChange={(e) => {
              const nextSize = Number(e.target.value);
              setInternalPageSize(nextSize);
              setInternalPage(0);
              onRowsPerPageChange?.(nextSize);
            }}
            style={{
              padding: '3px 6px',
              borderRadius: 6,
              border: '1px solid var(--border-strong, #CBD5E1)',
              fontSize: '0.78rem',
              backgroundColor: 'var(--surface-card, #FFFFFF)',
              color: 'var(--text-main, #0F172A)',
            }}
          >
            {pageSizeOptions.map((sz) => (
              <option key={sz} value={sz}>{sz}</option>
            ))}
          </select>
          <span>
            {effectiveTotalElements > 0
              ? `${effectivePageNumber * effectivePageSize + 1}–${Math.min((effectivePageNumber + 1) * effectivePageSize, effectiveTotalElements)} of ${effectiveTotalElements}`
              : '0 records'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            disabled={effectivePageNumber <= 0}
            onClick={() => {
              const prev = Math.max(0, effectivePageNumber - 1);
              setInternalPage(prev);
              onPageChange?.(prev);
            }}
            style={{
              padding: '4px 10px',
              borderRadius: 6,
              border: '1px solid var(--border-strong, #CBD5E1)',
              backgroundColor: 'var(--surface-card, #FFFFFF)',
              color: 'var(--text-main, #0F172A)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: effectivePageNumber <= 0 ? 'not-allowed' : 'pointer',
              opacity: effectivePageNumber <= 0 ? 0.4 : 1,
            }}
          >
            ‹ Prev
          </button>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-main, #0F172A)', fontWeight: 600 }}>
            Page {effectivePageNumber + 1} of {Math.max(1, effectiveTotalPages)}
          </span>
          <button
            type="button"
            disabled={effectiveLast}
            onClick={() => {
              const next = effectivePageNumber + 1;
              setInternalPage(next);
              onPageChange?.(next);
            }}
            style={{
              padding: '4px 10px',
              borderRadius: 6,
              border: '1px solid var(--border-strong, #CBD5E1)',
              backgroundColor: 'var(--surface-card, #FFFFFF)',
              color: 'var(--text-main, #0F172A)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: effectiveLast ? 'not-allowed' : 'pointer',
              opacity: effectiveLast ? 0.4 : 1,
            }}
          >
            Next ›
          </button>
        </div>
      </div>
    </div>
  );
}

export default DynamicTable;
