import { Component, DestroyRef, Input, OnDestroy, OnInit, Optional, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Params, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { forkJoin, Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  InventoryItem,
  InventoryListParams,
  InventoryManagerDashboardService,
  InventoryPagedResult,
} from '../../services/inventory-manager-dashboard.service';
import { PortalIconsModule } from '../../../../shared/components/portal-icons/portal-icons.module';
import { StockAdjustDialogComponent } from './components/stock-adjust-dialog/stock-adjust-dialog.component';
import {
  deriveStockStatus,
  formatStorageLocation,
  StockStatus,
  supplierNameOf,
  warehouseLabelFor,
} from '../../services/inventory-domain';
export { deriveStockStatus } from '../../services/inventory-domain';

export type StockFilter = 'all' | 'in-stock' | 'low-stock' | 'out-of-stock' | 'reserved';
export type DerivedStockStatus = StockStatus;
export type InventorySortField =
  | 'name'
  | 'sku'
  | 'available'
  | 'stockStatus'
  | 'unitCost'
  | 'updatedAt';

@Component({
  selector: 'app-inventory-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, PortalIconsModule, StockAdjustDialogComponent],
  templateUrl: './inventory-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./inventory-list.component.css'],
})
export class InventoryListComponent implements OnInit, OnDestroy {
  @Input() readOnly = false;
  Math = Math;
  private queryParamsSub?: Subscription;
  private searchSub?: Subscription;
  private searchSubject = new Subject<string>();
  private currentParams: Params = {};
  searchQuery = '';
  isServerPaged = false;
  selectedItemClass = 'All Product Classes';
  selectedSubcategory = 'All Subcategories';
  selectedStockStatus: StockFilter = 'all';
  selectedLocation = 'All Locations';

  showAdvancedFilters = false;
  selectedBrand = 'All Brands';
  selectedSystemType = 'All Systems';
  selectedRefrigerant = 'All Refrigerants';
  selectedVoltage = 'All Voltages';
  selectedPhase = 'All Phases';
  selectedSerialization = 'All Tracking';
  selectedType = 'All Item Forms';
  selectedSupplier = 'All Suppliers';
  selectedUnit = 'All Units';
  capacityMin: number | null = null;
  capacityMax: number | null = null;
  updatedFrom = '';
  updatedTo = '';

  sortField: InventorySortField = 'name';
  sortDirection: 'asc' | 'desc' = 'asc';

  allInventoryItems: InventoryItem[] = [];
  locationOptions: string[] = [];
  filteredItems: InventoryItem[] = [];
  inventoryItems: InventoryItem[] = [];
  loading = true;
  error: string | null = null;

  showDetailModal = false;
  selectedItem: InventoryItem | null = null;
  showSaveConfirmation = false;
  savedProduct: InventoryItem | null = null;
  showDeleteConfirmation = false;
  itemPendingDelete: InventoryItem | null = null;
  deletingItem = false;
  deleteError: string | null = null;
  showStockAdjustDialog = false;
  itemPendingAdjust: InventoryItem | null = null;

  currentPage = 1;
  itemsPerPage = 10;
  totalPages = 1;
  totalItems = 0;
  selectedRowId: string | null = null;

  constructor(
    private inventoryService: InventoryManagerDashboardService,
    private route: ActivatedRoute,
    private router: Router,
    @Optional() private destroyRef?: DestroyRef,
  ) {}

  ngOnInit(): void {
    if (this.route.snapshot?.data?.['readOnly'] !== undefined) {
      this.readOnly = Boolean(this.route.snapshot.data['readOnly']);
    }

    const stream$ = this.destroyRef
      ? this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef))
      : this.route.queryParams;

    this.queryParamsSub = stream$.subscribe((params) => {
      this.currentParams = params || {};
      this.applyRouteParams(this.currentParams);
    });

    this.searchSub = this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
    ).subscribe((term) => {
      this.searchQuery = term;
      this.applyFilters();
    });

    this.loadInventory();
  }

  ngOnDestroy(): void {
    this.queryParamsSub?.unsubscribe();
    this.searchSub?.unsubscribe();
    this.searchSubject.complete();
  }

  onSearchInput(value: string): void {
    this.searchSubject.next(value);
  }

  loadInventory(options: { force?: boolean } = {}): void {
    this.loading = true;
    this.error = null;
    let stream$ = forkJoin({
      items: this.inventoryService.getInventory(options),
      locations: this.inventoryService.getLocations(options),
    });
    if (this.destroyRef) {
      stream$ = stream$.pipe(takeUntilDestroyed(this.destroyRef));
    }
    stream$.subscribe({
      next: ({ items, locations }) => {
        this.allInventoryItems = items;
        this.locationOptions = locations.map((location) => location.warehouse);
        this.applyRouteParams(this.currentParams || this.route.snapshot?.queryParams || {});
        this.loading = false;
      },
      error: () => {
        this.error = 'Failed to load inventory';
        this.loading = false;
      },
    });
  }

  loadInventoryPaged(params: InventoryListParams): void {
    this.loading = true;
    this.error = null;
    let paged$ = this.inventoryService.getInventoryPaged(params);
    if (this.destroyRef) {
      paged$ = paged$.pipe(takeUntilDestroyed(this.destroyRef));
    }
    paged$.subscribe({
      next: (result) => {
        this.inventoryItems = result.items;
        this.totalItems = result.total;
        this.totalPages = result.totalPages;
        this.currentPage = result.page;
        this.loading = false;
      },
      error: () => {
        this.error = 'Failed to load inventory';
        this.loading = false;
      },
    });
  }

  private applyRouteParams(params: Params): void {
    if (params['search']) this.searchQuery = params['search'];
    if (params['stockStatus']) {
      const status = String(params['stockStatus']).toLowerCase();
      if (['all', 'in-stock', 'low-stock', 'out-of-stock', 'reserved'].includes(status)) {
        this.selectedStockStatus = status as StockFilter;
      }
    }
    if (params['itemClass']) this.selectedItemClass = params['itemClass'];
    if (params['subcategory']) this.selectedSubcategory = params['subcategory'];
    if (params['location']) this.selectedLocation = params['location'];
    this.applyFilters();
    const selected = params['selected'] ? this.selectItemById(params['selected']) : null;
    if (params['editSaved'] === '1' && selected && !this.readOnly) {
      this.savedProduct = selected;
      this.showSaveConfirmation = true;
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { editSaved: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  get itemClassOptions(): string[] {
    return this.unique(this.allInventoryItems.map((item) => this.itemClassOf(item)));
  }

  get subcategoryOptions(): string[] {
    const items = this.selectedItemClass === 'All Product Classes'
      ? this.allInventoryItems
      : this.allInventoryItems.filter((item) => this.itemClassOf(item) === this.selectedItemClass);
    return this.unique(items.map((item) => item.subcategory || 'Unclassified'));
  }

  get brandOptions(): string[] {
    return this.unique(this.allInventoryItems.map((item) => item.brand));
  }

  get systemTypeOptions(): string[] {
    return this.unique(this.allInventoryItems.map((item) => item.systemType));
  }

  get refrigerantOptions(): string[] {
    return this.unique(this.allInventoryItems.flatMap((item) => item.refrigerants || []));
  }

  get voltageOptions(): string[] {
    return this.unique(this.allInventoryItems.map((item) => item.voltage));
  }

  get phaseOptions(): string[] {
    return this.unique(this.allInventoryItems.map((item) => item.phase));
  }

  get supplierOptions(): string[] {
    return this.unique(this.allInventoryItems.map((item) => this.supplierOf(item)));
  }

  get unitOptions(): string[] {
    return this.unique(this.allInventoryItems.map((item) => item.unit));
  }

  get hasAdvancedFilters(): boolean {
    return this.selectedBrand !== 'All Brands'
      || this.selectedSystemType !== 'All Systems'
      || this.selectedRefrigerant !== 'All Refrigerants'
      || this.selectedVoltage !== 'All Voltages'
      || this.selectedPhase !== 'All Phases'
      || this.selectedSerialization !== 'All Tracking'
      || this.selectedType !== 'All Item Forms'
      || this.selectedSupplier !== 'All Suppliers'
      || this.selectedUnit !== 'All Units'
      || this.capacityMin !== null
      || this.capacityMax !== null
      || !!this.updatedFrom
      || !!this.updatedTo;
  }

  onItemClassChange(): void {
    this.selectedSubcategory = 'All Subcategories';
    this.applyFilters();
  }

  applyFilters(): void {
    const query = this.searchQuery.toLowerCase().trim();
    const fromDate = this.updatedFrom ? new Date(`${this.updatedFrom}T00:00:00`) : null;
    const toDate = this.updatedTo ? new Date(`${this.updatedTo}T23:59:59.999`) : null;

    this.filteredItems = this.allInventoryItems.filter((item) => {
      const searchable = [
        item.name,
        item.description,
        item.sku,
        item.brand,
        item.category,
        item.itemClass,
        item.subcategory,
        item.manufacturerPartNumber,
        ...(item.compatibleModels || []),
        ...(item.serialNumbers || []),
      ];
      const updatedAt = item.updatedAt ? new Date(item.updatedAt) : null;
      const stockStatus = deriveStockStatus(item);

      return (!query || searchable.some((value) => value?.toLowerCase().includes(query)))
        && (this.selectedItemClass === 'All Product Classes' || this.itemClassOf(item) === this.selectedItemClass)
        && (this.selectedSubcategory === 'All Subcategories' || (item.subcategory || 'Unclassified') === this.selectedSubcategory)
        && (this.selectedStockStatus === 'all'
          || (this.selectedStockStatus === 'reserved' ? item.reserved > 0 : stockStatus === this.selectedStockStatus))
        && (this.selectedLocation === 'All Locations'
          || item.location === this.selectedLocation)
        && (this.selectedBrand === 'All Brands' || item.brand === this.selectedBrand)
        && (this.selectedSystemType === 'All Systems' || item.systemType === this.selectedSystemType)
        && (this.selectedRefrigerant === 'All Refrigerants' || item.refrigerants?.includes(this.selectedRefrigerant))
        && (this.selectedVoltage === 'All Voltages' || item.voltage === this.selectedVoltage)
        && (this.selectedPhase === 'All Phases' || item.phase === this.selectedPhase)
        && (this.selectedSerialization === 'All Tracking'
          || (this.selectedSerialization === 'Serialized' ? item.isSerialized : !item.isSerialized))
        && (this.selectedType === 'All Item Forms' || item.type === this.selectedType)
        && (this.selectedSupplier === 'All Suppliers' || this.supplierOf(item) === this.selectedSupplier)
        && (this.selectedUnit === 'All Units' || item.unit === this.selectedUnit)
        && (this.capacityMin === null || Number(item.capacityBtu) >= this.capacityMin)
        && (this.capacityMax === null || Number(item.capacityBtu) <= this.capacityMax)
        && (!fromDate || (!!updatedAt && updatedAt >= fromDate))
        && (!toDate || (!!updatedAt && updatedAt <= toDate));
    });

    this.sortFilteredItems();
    this.totalItems = this.filteredItems.length;
    this.totalPages = Math.ceil(this.totalItems / this.itemsPerPage) || 1;
    this.currentPage = 1;
    this.updatePaginatedItems();
    this.selectedRowId = this.inventoryItems.length ? this.getItemId(this.inventoryItems[0]) : null;
  }

  sortFilteredItems(): void {
    const direction = this.sortDirection === 'asc' ? 1 : -1;
    const statusRank: Record<DerivedStockStatus, number> = {
      'out-of-stock': 0,
      'low-stock': 1,
      'in-stock': 2,
    };

    this.filteredItems.sort((a, b) => {
      let aValue: string | number = '';
      let bValue: string | number = '';
      switch (this.sortField) {
        case 'available':
        case 'unitCost':
          aValue = Number(a[this.sortField]) || 0;
          bValue = Number(b[this.sortField]) || 0;
          break;
        case 'stockStatus':
          aValue = statusRank[deriveStockStatus(a)];
          bValue = statusRank[deriveStockStatus(b)];
          break;
        case 'updatedAt':
          aValue = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          bValue = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
          break;
        default:
          aValue = (a[this.sortField] || '').toString().toLowerCase();
          bValue = (b[this.sortField] || '').toString().toLowerCase();
      }
      return aValue < bValue ? -direction : aValue > bValue ? direction : 0;
    });
  }

  toggleSortDirection(): void {
    this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    this.applyFilters();
  }

  updatePaginatedItems(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    this.inventoryItems = this.filteredItems.slice(startIndex, startIndex + this.itemsPerPage);
  }

  getStockStatus(item: InventoryItem): DerivedStockStatus {
    return deriveStockStatus(item);
  }

  getStockStatusLabel(item: InventoryItem): string {
    return {
      'out-of-stock': 'Out of stock',
      'low-stock': 'Low stock',
      'in-stock': 'In stock',
    }[deriveStockStatus(item)];
  }

  getStorageAddress(item: InventoryItem): string {
    return formatStorageLocation(item.location, item.binLocation || '') || '—';
  }

  warehouseLabel(warehouse: string): string {
    return warehouseLabelFor(warehouse) || warehouse;
  }

  getSupplierName(item: InventoryItem): string {
    return this.supplierOf(item);
  }

  openDetailModal(item: InventoryItem): void {
    this.selectedItem = item;
    this.selectedRowId = this.getItemId(item);
    this.showDetailModal = true;
  }

  closeDetailModal(): void {
    this.showDetailModal = false;
    this.selectedItem = null;
  }


  isItemStockEmpty(item: InventoryItem): boolean {
    return (item.available || 0) === 0 && (item.reserved || 0) === 0;
  }

  requestDeleteItem(item: InventoryItem): void {
    this.itemPendingDelete = item;
    this.deleteError = null;
    this.showDeleteConfirmation = true;
  }

  cancelDeleteItem(): void {
    if (this.deletingItem) return;
    this.showDeleteConfirmation = false;
    this.itemPendingDelete = null;
    this.deleteError = null;
  }

  confirmDeleteItem(): void {
    const item = this.itemPendingDelete;
    const id = item ? this.getItemId(item) : null;
    if (!id) return;
    this.deletingItem = true;
    this.deleteError = null;
    this.inventoryService.deleteItem(id).subscribe({
      next: () => {
        this.deletingItem = false;
        this.showDeleteConfirmation = false;
        this.itemPendingDelete = null;
        this.closeDetailModal();
        this.allInventoryItems = this.allInventoryItems.filter((entry) => this.getItemId(entry) !== id);
        this.applyFilters();
      },
      error: (err) => {
        this.deletingItem = false;
        this.deleteError = err?.error?.message || 'Failed to delete product';
      },
    });
  }

  closeSaveConfirmation(): void {
    this.showSaveConfirmation = false;
    this.savedProduct = null;
  }

  openStockAdjustDialog(item: InventoryItem): void {
    if (this.readOnly || item.isSerialized) return;
    this.itemPendingAdjust = item;
    this.showStockAdjustDialog = true;
  }

  closeStockAdjustDialog(): void {
    this.showStockAdjustDialog = false;
    this.itemPendingAdjust = null;
  }

  onStockAdjusted(updated: InventoryItem): void {
    const updatedId = this.getItemId(updated);
    this.allInventoryItems = this.allInventoryItems.map((entry) =>
      this.getItemId(entry) === updatedId ? { ...entry, ...updated } : entry,
    );
    if (this.selectedItem && this.getItemId(this.selectedItem) === updatedId) {
      this.selectedItem = { ...this.selectedItem, ...updated };
    }
    this.applyFilters();
    this.closeStockAdjustDialog();
    this.loadInventory({ force: true });
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.updatePaginatedItems();
      if (this.inventoryItems.length) this.selectRow(this.inventoryItems[0]);
    }
  }

  selectRow(item: InventoryItem): void {
    this.selectedRowId = this.getItemId(item);
    this.selectedItem = item;
  }

  getItemId(item: InventoryItem): string | null {
    return item._id || item.id || item.sku || null;
  }

  trackByItem(_index: number, item: InventoryItem): string {
    return item._id || item.id || item.sku || String(_index);
  }

  isRowSelected(item: InventoryItem): boolean {
    return this.selectedRowId === this.getItemId(item);
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
      this.updatePaginatedItems();
    }
  }

  prevPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.updatePaginatedItems();
    }
  }

  getPageNumbers(): number[] {
    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, this.currentPage - 2);
    const end = Math.min(this.totalPages, start + maxVisible - 1);
    if (end - start < maxVisible - 1) start = Math.max(1, end - maxVisible + 1);
    for (let page = start; page <= end; page++) pages.push(page);
    return pages;
  }

  clearFilters(): void {
    this.searchQuery = '';
    this.selectedItemClass = 'All Product Classes';
    this.selectedSubcategory = 'All Subcategories';
    this.selectedStockStatus = 'all';
    this.selectedLocation = 'All Locations';
    this.selectedBrand = 'All Brands';
    this.selectedSystemType = 'All Systems';
    this.selectedRefrigerant = 'All Refrigerants';
    this.selectedVoltage = 'All Voltages';
    this.selectedPhase = 'All Phases';
    this.selectedSerialization = 'All Tracking';
    this.selectedType = 'All Item Forms';
    this.selectedSupplier = 'All Suppliers';
    this.selectedUnit = 'All Units';
    this.capacityMin = null;
    this.capacityMax = null;
    this.updatedFrom = '';
    this.updatedTo = '';
    this.sortField = 'name';
    this.sortDirection = 'asc';
    this.showAdvancedFilters = false;
    this.applyFilters();
  }

  private itemClassOf(item: InventoryItem): string {
    return item.itemClass || 'Unclassified';
  }

  private selectItemById(id: string): InventoryItem | null {
    const index = this.filteredItems.findIndex((item) => this.getItemId(item) === id);
    if (index < 0) return null;
    const item = this.filteredItems[index];
    this.currentPage = Math.floor(index / this.itemsPerPage) + 1;
    this.updatePaginatedItems();
    this.selectRow(item);
    return item;
  }

  private supplierOf(item: InventoryItem): string {
    return supplierNameOf(item);
  }

  private unique(values: Array<string | undefined>): string[] {
    return [...new Set(values.map((value) => value?.trim()).filter((value): value is string => !!value))]
      .sort((a, b) => a.localeCompare(b));
  }
}
